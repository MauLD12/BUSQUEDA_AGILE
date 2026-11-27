// Despliegue temporal real de los archivos compilados, con base de demostración independiente.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
assert.ok(existsSync('dist/index.html'),'Falta compilar la interfaz (npm run build).');
const reserved=createServer();reserved.listen(0,'127.0.0.1');await once(reserved,'listening');const port=reserved.address().port;await new Promise(r=>reserved.close(r));
const dir=mkdtempSync(join(tmpdir(),'upao-deploy-'));const base=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:String(port),DB_PATH:join(dir,'demo.sqlite')},stdio:['ignore','pipe','pipe']});
let log='';let exit=once(child,'close');child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
try{
 let root;for(let i=0;i<80;i++){if(child.exitCode!==null)throw Error('El servidor terminó: '+log);try{root=await fetch(base);if(root.ok)break}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.ok(root?.ok,'El servicio no arrancó. '+log);const html=await root.text();assert.match(html,/id="root"/);
 const asset=html.match(/<script[^>]+src="([^" ]+)"/i)?.[1];assert.ok(asset,'No se encontró el bundle de React.');const js=await fetch(new URL(asset,base));assert.ok(js.ok);assert.match(js.headers.get('content-type')||'',/javascript/);assert.ok((await js.text()).length>100);
 const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario:'000900003',clave:'12345678'})});assert.equal(login.status,200);const session=await login.json();assert.equal(session.usuario.rol,'estudiante');const cookie=login.headers.get('set-cookie').split(';')[0];const me=await fetch(base+'/api/me',{headers:{Cookie:cookie}});assert.equal(me.status,200);assert.equal((await me.json()).usuario.codigo,'000900003');
 const denegado=await fetch(base+'/api/estudiantes',{headers:{Cookie:cookie}});assert.equal(denegado.status,403);
 const staff=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario:'000900002',clave:'12345678'})});assert.equal(staff.status,200);const staffCookie=staff.headers.get('set-cookie').split(';')[0];const listado=await fetch(base+'/api/estudiantes',{headers:{Cookie:staffCookie}});assert.equal(listado.status,200);const alumnos=await listado.json();assert.equal(alumnos.length,2);assert.ok(alumnos.every(x=>!('clave' in x)));
 const denied=await fetch(base+'/api/libros',{headers:{Cookie:cookie}});assert.equal(denied.status,403);const books=await fetch(base+'/api/libros',{headers:{Cookie:staffCookie}});assert.equal(books.status,200);assert.deepEqual(await books.json(),[]);
 const staffSession=await staff.json();const nuevo=await fetch(base+'/api/libros',{method:'POST',headers:{Cookie:staffCookie,'Content-Type':'application/json','X-CSRF-Token':staffSession.csrf},body:JSON.stringify({codigo:'LIB-SMOKE',titulo:'Libro de prueba',autores:['Ana Pérez'],categoria:'Ingeniería',cantidad:3})});assert.equal(nuevo.status,200);const datos=await (await fetch(base+'/api/libros',{headers:{Cookie:staffCookie}})).json();assert.equal(datos[0].disponibles,3);
 const catalogo=await fetch(base+'/api/catalogo?q=LIB-SMOKE',{headers:{Cookie:cookie}});assert.equal(catalogo.status,200);const resultado=await catalogo.json();assert.equal(resultado.libros.length,1);assert.equal(resultado.libros[0].disponibles,3);
 console.log('SMOKE OK: HTML, bundle JS, API, sesión, padrón, catálogo y búsqueda estudiantil. Base temporal.');
}catch(e){console.error(log);throw e}
finally{if(child.exitCode===null)child.kill();await exit;rmSync(dir,{recursive:true,force:true});}
