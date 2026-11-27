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
function reset(){db.exec('DELETE FROM ejemplares_ubicaciones; DELETE FROM ejemplares; DELETE FROM libro_autores; DELETE FROM libros; DELETE FROM estudiantes_cambios; DELETE FROM padron_lotes; DELETE FROM sesiones; DELETE FROM usuarios; DELETE FROM carreras; DELETE FROM sqlite_sequence;');}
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
const nuevo=async(d={})=>ok(await call('b','/libros','POST',{codigo:'LIB-104',titulo:'Inteligencia artificial',autores:['Stuart Russell','Peter Norvig'],categoria:'Ingeniería',cantidad:3,...d})).data.id;
const buscar=async(q='',categoria='')=>ok(await call('e','/catalogo?'+new URLSearchParams({q,categoria}))).data.libros;
const copias=async()=>ok(await call('b','/libros')).data[0].ejemplares;
caso('CP-04-01','Buscar por título, código y segundo autor sin duplicados',async()=>{
 await nuevo();await nuevo({codigo:'LIB-105',titulo:'Inteligencia artificial aplicada',categoria:'Tecnología'});
 for(const q of ['LIB-104','inteligencia artificial','Peter Norvig','  peter   norvig  ']){const r=await buscar(q,'Ingeniería');eq(r.length,1);eq(r[0].codigo,'LIB-104');assert.deepEqual(r[0].autores,['Stuart Russell','Peter Norvig']);eq(r[0].disponibles,3);}
 eq((await buscar('','Tecnología'))[0].codigo,'LIB-105');eq((await buscar()).length,2);
});
caso('CP-04-02','Sin resultados y sin copias disponibles',async()=>{
 await nuevo({cantidad:1});eq((await buscar('ZZ-NO-EXISTE')).length,0);const e=(await copias())[0];ok(await call('b',`/ejemplares/${e.id}/estado`,'PATCH',{estado:'mantenimiento'}));const r=await buscar('LIB-104');eq(r.length,1);eq(r[0].total,1);eq(r[0].disponibles,0);
});
caso('CP-04-03','Disponibilidad reciente y catálogo de solo lectura',async()=>{
 const id=await nuevo({codigo:'LIB-101'});eq((await buscar('LIB-101'))[0].disponibles,3);const e=(await copias())[0];ok(await call('b',`/ejemplares/${e.id}/estado`,'PATCH',{estado:'baja'}));const r=(await buscar('LIB-101'))[0];eq(r.disponibles,2);eq(r.total,3);assert.ok(!('ejemplares' in r));eq((await call('e',`/libros/${id}`,'PUT',{titulo:'Alterado'})).status,403);eq((await call('e','/libros')).status,403);eq((await call('e',`/ejemplares/${e.id}/estado`,'PATCH',{estado:'disponible'})).status,403);eq((await http('/catalogo')).status,401);eq((await call('b','/catalogo')).status,403);eq((await call('e','/catalogo?categoria=Invalida')).status,400);eq((await call('e','/catalogo?q=a&q=b')).status,400);eq((await call('e','/catalogo?q='+encodeURIComponent('a'.repeat(201)))).status,400);
});
