import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'upao-casos-'));
const dbPath=join(dir,'qa.sqlite');
process.env.DB_PATH=dbPath;
const {db}=await import('../server/db.js');
const {crearApp}=await import('../server/app.js');
const count=t=>one(`SELECT COUNT(*) n FROM ${t}`).n;
const fixture=f=>readFileSync(new URL('./fixtures/'+f,import.meta.url)).toString('base64');
async function importar(f,periodo='2027-I'){return ok(await call('a','/padron/aplicar','POST',{excel:fixture(f),periodo}));}
const eq=assert.equal,neq=assert.notEqual;
const one=(sql,...args)=>db.prepare(sql).get(...args);
let base,sessions;
const roles={a:'000900001',b:'000900002',e:'000900003',o:'000900004'};
function ok(x){eq(x.status,200,JSON.stringify(x.data));return x;}
function reset(){db.exec('DELETE FROM estudiantes_cambios; DELETE FROM padron_lotes; DELETE FROM sesiones; DELETE FROM usuarios; DELETE FROM carreras; DELETE FROM sqlite_sequence;');}
async function http(path,method='GET',body,sess,raw=false){
 const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(sess?{Cookie:sess.cookie,'X-CSRF-Token':sess.csrf}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 return {status:r.status,data:raw?Buffer.from(await r.arrayBuffer()):await r.json(),cookie:r.headers.get('set-cookie')};
}
async function login(usuario,clave='12345678'){return http('/login','POST',{usuario,clave});}
async function call(role,path,method='GET',body,raw=false){
 if(!sessions[role]){const x=ok(await login(roles[role]));sessions[role]={cookie:x.cookie.split(';')[0],csrf:x.data.csrf};}
 return http(path,method,body,sessions[role],raw);
}
function caso(id,title,fn){test(`${id} | ${title}`,{concurrency:false,timeout:20000},async()=>{
 reset();sessions={};let srv;
 try {srv=crearApp().listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{srv.once('listening',resolve);srv.once('error',reject)});base='http://127.0.0.1:'+srv.address().port;await fn();}
 finally {if(srv){srv.closeAllConnections?.();await new Promise(resolve=>srv.close(resolve));}}
});}
after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
caso("CP-02-01","Importar un estudiante nuevo",async()=>{
  ok(await call('b','/padron/aplicar','POST',{excel:fixture('padron_nuevo.xlsx'),periodo:'2027-I'}));eq((await call('b','/padron/lotes')).data[0].responsable,'000900002');let u=one('SELECT ciclo,activo FROM usuarios WHERE codigo=?','000900050');eq(u.ciclo,6);eq(u.activo,1);const listado=ok(await call('b','/estudiantes')).data;assert.ok(listado.some(x=>x.codigo==='000900050'));assert.ok(listado.every(x=>!('clave' in x)));eq((await call('e','/estudiantes')).status,403)
});
caso("CP-02-02","Impedir registro y edición manual",async()=>{
  let n=count('usuarios'),antes=one('SELECT nombres,ciclo FROM usuarios WHERE id=3');for(const r of ['a','b','e']){eq((await call(r,'/estudiantes','POST',{codigo:'000900901'})).status,403);eq((await call(r,'/estudiantes/3','PUT',{nombres:'Cambio',ciclo:8})).status,403)}eq(count('usuarios'),n);assert.deepEqual(one('SELECT nombres,ciclo FROM usuarios WHERE id=3'),antes);
});
caso("CP-02-03","Desactivar y reactivar por administrador",async()=>{
  await call('o','/me');eq((await call('b','/estudiantes/4/estado','PATCH',{activo:false})).status,403);ok(await call('a','/estudiantes/4/estado','PATCH',{activo:false}));eq(one('SELECT activo FROM usuarios WHERE id=4').activo,0);eq((await call('o','/me')).status,401);eq((await login('000900004')).status,401);ok(await call('a','/estudiantes/4/estado','PATCH',{activo:true}));ok(await login('000900004'));
});
caso("CP-02-04","Importar el padrón académico",async()=>{
  let body={excel:fixture('padron_entregado.xlsx'),periodo:'2027-I'};let x=await call('a','/padron/aplicar','POST',body);ok(x);assert.deepEqual(x.data.resumen,{total:4,nuevos:2,actualizar:2,sin_cambios:0,errores:0});eq(count('padron_lotes'),1);eq(count('estudiantes_cambios'),4);eq((await call('a','/padron/aplicar','POST',body)).status,409)
});
caso("CP-02-05","Rechazar archivos incorrectos y accesos sin permiso",async()=>{
  let n=count('usuarios');for(const f of ['padron_duplicados.xlsx','padron_carrera_inexistente.xlsx','padron_ciclo_invalido.xlsx','padron_id_invalido.xlsx'])eq((await call('a','/padron/aplicar','POST',{excel:fixture(f),periodo:'2027-I'})).status,409);for(const r of ['e'])eq((await call(r,'/padron/aplicar','POST',{excel:fixture('padron_nuevo.xlsx'),periodo:'2027-I'})).status,403);eq(count('usuarios'),n);eq(count('padron_lotes'),0);eq((await call('e','/padron/lotes')).status,403);eq((await call('e','/padron/vista-previa','POST',{excel:fixture('padron_nuevo.xlsx'),periodo:'2027-I'})).status,403)
});
caso("CP-02-06","Conservar estados al importar otro padrón",async()=>{
  let antes=one('SELECT ciclo,activo,clave FROM usuarios WHERE codigo=?','000900004');await importar('padron_actualizar.xlsx');assert.deepEqual(one('SELECT ciclo,activo,clave FROM usuarios WHERE codigo=?','000900004'),antes);
  ok(await call('a','/estudiantes/4/estado','PATCH',{activo:false}));await importar('padron_entregado.xlsx','2027-II');let u=one('SELECT ciclo,activo,clave FROM usuarios WHERE codigo=?','000900004');eq(u.activo,0);eq(u.ciclo,5);eq(u.clave,antes.clave);
  let nuevo=one('SELECT id,activo FROM usuarios WHERE codigo=?','000900050');eq(nuevo.activo,1);eq((await login('000900050','12345678')).status,401);eq((await call('a',`/usuarios/${nuevo.id}/restablecer`,'POST',{identidad_verificada:true,nueva:'Nueva123',confirmar:'Nueva123'})).status,404);
});
