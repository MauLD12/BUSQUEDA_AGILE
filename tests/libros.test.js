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
const libro=(d={})=>({codigo:'LIB-QA-01',titulo:'Algoritmos QA',autores:['Ana Pérez','Luis Rojas'],categoria:'Ingeniería',cantidad:3,...d});
const crear=async(d={})=>ok(await call('b','/libros','POST',libro(d))).data.id;
const listado=async()=>ok(await call('b','/libros')).data;
const copia=async()=>{await crear({codigo:'LIB-101'});return (await listado())[0].ejemplares[0].id;};
caso('CP-03-01','Crear título con autores y copias',async()=>{const id=await crear();const b=(await listado())[0];eq(b.id,id);eq(b.total,3);eq(b.disponibles,3);assert.deepEqual(b.autores,['Ana Pérez','Luis Rojas']);eq(new Set(b.ejemplares.map(e=>e.codigo)).size,3);assert.ok(b.ejemplares.every(e=>e.libro_id===id));});
caso('CP-03-02','Rechazar datos de libro inválidos',async()=>{await crear();eq((await call('b','/libros','POST',libro())).status,409);for(const d of [{cantidad:-1},{cantidad:1.5},{cantidad:0},{titulo:''},{autores:[]},{autores:['Ana Pérez','ana pérez']},{categoria:'Falsa'}])eq((await call('b','/libros','POST',libro({codigo:'LIB-QA-02',...d}))).status,400);eq(one('SELECT COUNT(*) n FROM libros').n,1);eq(one('SELECT COUNT(*) n FROM ejemplares').n,3);});
caso('CP-03-03','Ubicación e historial',async()=>{const id=await copia();for(const d of [{sala:'Sala A',estante:'E-2',fila:'F-1'},{sala:'Sala B',estante:'E-5',fila:'F-3'}])ok(await call('b',`/ejemplares/${id}/ubicacion`,'PATCH',d));const h=ok(await call('b',`/ejemplares/${id}/ubicaciones`)).data;eq(h.length,2);eq(h[0].sala_anterior,'Sala A');eq(h[0].sala_nueva,'Sala B');eq(h[0].responsable,roles.b);const b=(await listado())[0];eq(b.disponibles,3);eq(b.ejemplares[0].fila,'F-3');});
caso('CP-03-04','Baja conserva el registro',async()=>{const id=await copia();ok(await call('b',`/ejemplares/${id}/estado`,'PATCH',{estado:'baja'}));const b=(await listado())[0];eq(b.total,3);eq(b.disponibles,2);eq(one('SELECT estado FROM ejemplares WHERE id=?',id).estado,'baja');eq((await call('b',`/ejemplares/${id}/ubicacion`,'PATCH',{sala:'Sala A',estante:'E-2',fila:'F-1'})).status,409);});
caso('CP-03-05','Editar, agregar ejemplares y comprobar permisos',async()=>{const id=await crear();const e=(await listado())[0].ejemplares[0].id;ok(await call('b',`/libros/${id}`,'PUT',libro({titulo:'Algoritmos revisados'})));ok(await call('b',`/libros/${id}/ejemplares`,'POST',{codigo:'LIB-QA-01-004'}));ok(await call('b',`/ejemplares/${e}`,'PUT',{codigo:'LIB-QA-01-010'}));eq((await call('b',`/libros/${id}/ejemplares`,'POST',{codigo:'LIB-QA-01-010'})).status,409);ok(await call('b',`/ejemplares/${e}/estado`,'PATCH',{estado:'mantenimiento'}));const b=(await listado())[0];eq(b.titulo,'Algoritmos revisados');eq(b.total,4);eq(b.disponibles,3);for(const role of ['a','e']){eq((await call(role,'/libros','POST',libro())).status,403);eq((await call(role,`/libros/${id}`,'PUT',libro())).status,403);eq((await call(role,`/libros/${id}/ejemplares`,'POST',{codigo:'OTRO-001'})).status,403);eq((await call(role,`/ejemplares/${e}`,'PUT',{codigo:'OTRO-002'})).status,403);eq((await call(role,`/ejemplares/${e}/estado`,'PATCH',{estado:'baja'})).status,403);eq((await call(role,`/ejemplares/${e}/ubicacion`,'PATCH',{sala:'Sala X',estante:'E',fila:'F'})).status,403);}eq((await call('e','/libros')).status,403);ok(await call('a','/libros'));eq((await http('/libros')).status,401);});
