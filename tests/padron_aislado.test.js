import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const carpeta=mkdtempSync(join(tmpdir(),'biblioteca-padroauto-'));
process.env.DB_PATH=join(carpeta,'biblioteca.sqlite');
const {uno,ejecutar,transaccion}=await import('../server/db.js');
const {datosIniciales}=await import('../server/seed.js');
const {registrarPadron}=await import('../server/padron.js');
transaccion(datosIniciales);
const a=uno("SELECT * FROM usuarios WHERE rol='administrador'"), alumno=uno("SELECT * FROM usuarios WHERE rol='estudiante' LIMIT 1");
const rutas=new Map(),app={locals:{},get:(k,f)=>rutas.set('GET '+k,f),post:(k,f)=>rutas.set('POST '+k,f),patch:(k,f)=>rutas.set('PATCH '+k,f),put:(k,f)=>rutas.set('PUT '+k,f)};
const ruta=(fn,_p=true,roles)=>req=>{if(roles&&!roles.includes(req.u.rol)){const e=Error('Prohibido');e.status=403;throw e;}return fn({u:req.u},{},req)};
registrarPadron(app,ruta);
const excel=n=>readFileSync(new URL('./fixtures/'+n,import.meta.url)).toString('base64');
const llamar=(m,p,x,usuario=a)=>rutas.get(m+' '+p)({body:x,u:usuario});
const archivo=excel('padron_nuevo.xlsx');

test('el archivo rechazado no registra alumnos ni lotes (todo o nada)',()=>{
 const input={excel:excel('padron_duplicados.xlsx'),periodo:'2027-I'};
 const previo=llamar('POST','/api/padron/vista-previa',input);
 assert.equal(previo.resumen.errores,1);
 assert.match(previo.filas[1].problemas.join(' '),/Código repetido/);
 assert.match(previo.filas[1].problemas.join(' '),/Correo repetido/);
 assert.throws(()=>llamar('POST','/api/padron/aplicar',input),{status:409});
 assert.equal(uno("SELECT COUNT(*) AS n FROM usuarios WHERE codigo='000900050'").n,0);
 assert.equal(uno('SELECT COUNT(*) AS n FROM padron_lotes').n,0);
});
test('un código ocupado por administrador o bibliotecario nunca se reusa para alumno',()=>{
 ejecutar("UPDATE usuarios SET codigo='000900050' WHERE id=?",a.id);
 const r=llamar('POST','/api/padron/vista-previa',{excel:archivo,periodo:'2027-I'});
 assert.equal(r.resumen.errores,1);
 assert.match(r.filas[0].problemas.join(' '),/cuenta del personal/);
 ejecutar('UPDATE usuarios SET codigo=? WHERE id=?',a.codigo,a.id);
});
test('rechaza correo institucional que pertenece a otra cuenta aunque cambie el código',()=>{
 ejecutar("UPDATE usuarios SET correo='mquisper5@upao.edu.pe' WHERE id=?",a.id);
 const r=llamar('POST','/api/padron/vista-previa',{excel:archivo,periodo:'2027-I'});
 assert.equal(r.resumen.errores,1);
 assert.match(r.filas[0].problemas.join(' '),/Correo ya asignado/);
 ejecutar('UPDATE usuarios SET correo=? WHERE id=?',a.correo,a.id);
});
test('un clic importa todo el lote sin confirmar, nuevos activos en padrón',()=>{
 const n=llamar('POST','/api/padron/aplicar',{excel:archivo,periodo:'2027-I'});
 assert.equal(n.resumen.nuevos,1);
 assert.equal(uno("SELECT activo FROM usuarios WHERE codigo='000900050'").activo,1);
 assert.equal(uno("SELECT COUNT(*) AS n FROM estudiantes_cambios WHERE fuente='padron'").n,1);
 assert.equal(uno('SELECT COUNT(*) AS n FROM padron_lotes').n,1);
 assert.equal(uno('SELECT activo FROM usuarios WHERE id=?',alumno.id).activo,1);
 assert.throws(()=>llamar('POST','/api/padron/aplicar',{excel:archivo,periodo:'2027-I'}),{status:409});
 assert.throws(()=>llamar('POST','/api/padron/aplicar',{excel:archivo,periodo:'2027-II'},alumno),{status:403});
});
test('Padrón nuevo conserva ausentes activos y no reactiva cuentas inactivas',()=>{
 const antes=uno("SELECT activo,ciclo,clave FROM usuarios WHERE codigo='000900004'");
 llamar('POST','/api/padron/aplicar',{excel:excel('padron_actualizar.xlsx'),periodo:'2027-II'});
 assert.deepEqual(uno("SELECT activo,ciclo,clave FROM usuarios WHERE codigo='000900004'"),antes);
 ejecutar("UPDATE usuarios SET activo=0 WHERE codigo='000900004'");
 llamar('POST','/api/padron/aplicar',{excel:excel('padron_entregado.xlsx'),periodo:'2027-II'});
 const despues=uno("SELECT activo,ciclo,clave FROM usuarios WHERE codigo='000900004'");
 assert.equal(despues.activo,0);assert.equal(despues.ciclo,5);assert.equal(despues.clave,antes.clave);
});
test('Rechaza padrón con ID sin ceros iniciales y conserva la base',()=>{
 const antes=uno('SELECT COUNT(*) AS n FROM usuarios').n;
 const entrada={excel:excel('padron_id_invalido.xlsx'),periodo:'2027-I'};
 const previo=llamar('POST','/api/padron/vista-previa',entrada);
 assert.equal(previo.resumen.errores,1);
 assert.match(previo.filas[0].problemas.join(' '),/9 dígitos/);
 assert.throws(()=>llamar('POST','/api/padron/aplicar',entrada),{status:409});
 assert.equal(uno('SELECT COUNT(*) AS n FROM usuarios').n,antes);
});
test.after(async()=>{const {db}=await import('../server/db.js');db.close();rmSync(carpeta,{recursive:true,force:true});});

test('bibliotecario importa y queda identificado; estudiante no puede consultar lotes',()=>{
 const b=uno("SELECT * FROM usuarios WHERE rol='bibliotecario'");
 const input={excel:archivo,periodo:'2027-III'};
 llamar('POST','/api/padron/vista-previa',input,b);
 llamar('POST','/api/padron/aplicar',input,b);
 assert.equal(llamar('GET','/api/padron/lotes',{},b)[0].responsable,b.codigo);
 assert.throws(()=>llamar('GET','/api/padron/lotes',{},alumno),{status:403});
});

test('solo administrador cambia estado; revoca sesiones; no permite edición manual',()=>{
 const b=uno("SELECT * FROM usuarios WHERE rol='bibliotecario'");
 const u=uno("SELECT * FROM usuarios WHERE codigo='000900003'");
 const estado=(actor,activo)=>rutas.get('PATCH /api/estudiantes/:id/estado')({u:actor,params:{id:u.id},body:{activo}});
 for(const actor of [a,b,alumno]){
  assert.throws(()=>rutas.get('POST /api/estudiantes')({u:actor,body:{}}),{status:403});
  assert.throws(()=>rutas.get('PUT /api/estudiantes/:id')({u:actor,params:{id:u.id},body:{}}),{status:403});
 }
 assert.throws(()=>estado(b,false),{status:403});assert.throws(()=>estado(alumno,false),{status:403});
 ejecutar("INSERT INTO sesiones(token,usuario_id,vence) VALUES('token-ficticio',?,'2099-01-01T00:00:00.000Z')",u.id);
 estado(a,false);assert.equal(uno('SELECT activo FROM usuarios WHERE id=?',u.id).activo,0);assert.equal(uno('SELECT COUNT(*) n FROM sesiones WHERE usuario_id=?',u.id).n,0);
 estado(a,true);assert.equal(uno('SELECT activo FROM usuarios WHERE id=?',u.id).activo,1);assert.equal(uno('SELECT clave FROM usuarios WHERE id=?',u.id).clave,u.clave);
});
