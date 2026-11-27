import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'upao-casos-'));
const dbPath=join(dir,'qa.sqlite');
process.env.DB_PATH=dbPath;
const {db}=await import('../server/db.js');
const {crearApp}=await import('../server/app.js');
const {verificar}=await import('../server/util.js');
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
caso("CP-01-01","Ingreso con ID de los tres roles",async()=>{
  for(const [r,rol] of [['a','administrador'],['b','bibliotecario'],['e','estudiante']]){let x=await call(r,'/me');ok(x);eq(x.data.usuario.rol,rol);eq('clave' in x.data.usuario,false)};eq((await login('mgarciar903@example.invalid')).status,401); for(const invalido of ['900003','00090003','0009000030','001900003','00090000A',' 000900003','EST001',900003]) eq((await login(invalido)).status,401)
});
caso("CP-01-02","Credenciales incorrectas o cuenta inactiva",async()=>{
  db.prepare('UPDATE usuarios SET activo=0 WHERE codigo=?').run(roles.o);for(const u of ['000900003','000999999','000900004']){let x=await login(u,u==='000900004'?'12345678':'Incorrect1');eq(x.status,401);eq(x.cookie,null)}
});
caso("CP-01-03","Campos vacíos",async()=>{
  for(const [u,k,s] of [['','12345678',400],['000900003','',401]]){let x=await login(u,k);eq(x.status,s);eq(x.cookie,null)}
});
caso("CP-01-04","Permisos y cierre de sesión",async()=>{
  eq((await call('e','/panel/administrador')).status,403);eq((await call('e','/panel/bibliotecario')).status,403);ok(await call('e','/panel/estudiante'));eq((await call('e','/libros')).status,403);eq((await call('e','/libros','POST',{})).status,403);eq((await call('e','/me?id=4')).data.usuario.codigo,roles.e);ok(await call('e','/logout','POST'));eq((await call('e','/me')).status,401)
});
caso("CP-01-05","Límite de intentos fallidos",async()=>{
  for(let i=0;i<12;i++)eq((await login('000999999','Incorrect1')).status,401);eq((await login('000900003','12345678')).status,429)
});
caso("CP-01-06","Caducidad y hash de credenciales",async()=>{
  ok(await call('e','/me'));let u=one('SELECT clave FROM usuarios WHERE id=?',3);neq(u.clave,'12345678');assert.ok(verificar('12345678',u.clave));db.prepare('UPDATE sesiones SET vence=?').run('2000-01-01T00:00:00.000Z');eq((await call('e','/me')).status,401)
});
