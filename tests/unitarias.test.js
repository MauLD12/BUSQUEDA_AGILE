import {test, beforeEach, after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {idUsuarioValido,idUsuario,cifrar,verificar,hashToken} from '../server/util.js';
const dir=mkdtempSync(join(tmpdir(),'upao-auth-'));
process.env.DB_PATH=join(dir,'pruebas.sqlite');
const {db,transaccion}=await import('../server/db.js');
const {datosIniciales}=await import('../server/seed.js');
const {crearAuth}=await import('../server/auth.js');
let auth;
beforeEach(()=>{db.exec('DELETE FROM estudiantes_cambios; DELETE FROM padron_lotes; DELETE FROM sesiones; DELETE FROM usuarios; DELETE FROM carreras; DELETE FROM sqlite_sequence;');transaccion(datosIniciales);auth=crearAuth();});
after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
const respuesta=()=>({headers:{},setHeader(k,v){this.headers[k]=v}});
function ingresar(usuario='000900003',clave='12345678'){
 const res=respuesta(), data=auth.iniciar({ip:'local',body:{usuario,clave}},res);
 return {data,cookie:res.headers['Set-Cookie'].split(';')[0],headers:res.headers};
}
function sesion(x,method='GET',csrf=x.data.csrf){return auth.autenticar({headers:{cookie:x.cookie,'x-csrf-token':csrf},method});}
const status=n=>({status:n});
test('UT-01 | ID con ceros iniciales',()=>{assert.equal(idUsuario('000900003'),'000900003');assert.equal(idUsuarioValido('000900003'),true);});
test('UT-02 | Rechazar formato incorrecto',()=>{for(const x of ['900003','00090003','0009000030','001900003','00090000A',' 000900003','EST001',900003]){assert.equal(idUsuarioValido(x),false);assert.throws(()=>idUsuario(x),status(400));}});
test('UT-03 | Proteger contraseña y usar sal diferente',()=>{const a=cifrar('12345678'),b=cifrar('12345678');assert.notEqual(a,b);assert.notEqual(a,'12345678');assert.ok(verificar('12345678',a));assert.equal(verificar('Incorrect1',a),false);});
test('UT-04 | Autenticar los tres roles con datos persistidos',()=>{for(const [id,rol] of [['000900001','administrador'],['000900002','bibliotecario'],['000900003','estudiante']]){const x=ingresar(id);assert.equal(x.data.usuario.rol,rol);assert.equal(x.data.usuario.codigo,id);assert.equal('clave' in x.data.usuario,false);assert.match(x.headers['Set-Cookie'],/HttpOnly; SameSite=Strict/);assert.equal(auth.perfil(sesion(x)).usuario.rol,rol);}});
test('UT-05 | Rechazar contraseña incorrecta, ID inexistente y cuenta inactiva',()=>{db.prepare('UPDATE usuarios SET activo=0 WHERE codigo=?').run('000900004');for(const [id,k] of [['000900003','Incorrect1'],['000999999','12345678'],['000900004','12345678']])assert.throws(()=>ingresar(id,k),status(401));assert.equal(db.prepare('SELECT COUNT(*) n FROM sesiones').get().n,0);});
test('UT-06 | Campos vacíos',()=>{assert.throws(()=>ingresar('','12345678'),status(400));assert.throws(()=>ingresar('000900003',''),status(401));});
test('UT-07 | Permisos por rol, CSRF y cierre de sesión',()=>{const x=ingresar();const s=sesion(x);assert.throws(()=>auth.comprobarRol(s,['administrador']),status(403));auth.comprobarRol(s,['estudiante']);assert.throws(()=>sesion(x,'POST','incorrecto'),status(403));const res=respuesta();auth.salir(sesion(x,'POST'),res);assert.match(res.headers['Set-Cookie'],/Max-Age=0/);assert.throws(()=>sesion(x),status(401));});
test('UT-08 | Bloqueo después de doce fallos',()=>{for(let i=0;i<12;i++)assert.throws(()=>ingresar('000999999','Incorrect1'),status(401));assert.throws(()=>ingresar(),status(429));});
test('UT-09 | Caducidad y protección del token',()=>{const x=ingresar();const token=x.cookie.split('=')[1];assert.ok(db.prepare('SELECT token FROM sesiones WHERE token=?').get(hashToken(token)));assert.equal(db.prepare('SELECT token FROM sesiones WHERE token=?').get(token),undefined);db.exec("UPDATE sesiones SET vence='2000-01-01T00:00:00.000Z'");assert.throws(()=>sesion(x),status(401));});
test('UT-10 | Conservación de usuarios y contraseñas al reinicializar',()=>{const antes=db.prepare('SELECT codigo,clave FROM usuarios ORDER BY id').all();transaccion(datosIniciales);assert.deepEqual(db.prepare('SELECT codigo,clave FROM usuarios ORDER BY id').all(),antes);});
test('UT-11 | No existen tablas de préstamos ni catálogo',()=>{const tablas=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name);for(const nombre of ['libros','prestamos','solicitudes','ejemplares'])assert.ok(!tablas.includes(nombre));});
