// Pruebas de extremo a extremo: Chromium/Edge real + React + Express + SQLite.
// Cada caso inicia un servidor y una base temporal independientes del sistema de trabajo.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdtemp, rm, mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

let browser;
before(async()=>{
  const options = {headless:process.env.BROWSER_VISIBLE!=='1'};
  if(process.env.BROWSER_PATH) options.executablePath=process.env.BROWSER_PATH;
  else if(process.env.BROWSER_CHANNEL || process.platform==='win32') options.channel=process.env.BROWSER_CHANNEL || 'msedge';
  browser=await chromium.launch(options);
});
after(async()=>{await browser?.close()});

const pause=ms=>new Promise(r=>setTimeout(r,ms));
const pass='12345678'; // Exclusivamente para cuentas de la base temporal.
async function login(page, codigo, clave=pass){
  await page.getByPlaceholder('Ingresa tu ID').fill(codigo);
  await page.getByPlaceholder('Tu contraseña').fill(clave);
  await page.getByRole('button',{name:'Ingresar al sistema'}).click();
}
async function visible(locator){await locator.waitFor({state:'visible'});assert.ok(await locator.isVisible());}
async function iniciarServidor(){
  const dir=await mkdtemp(join(tmpdir(),'upao-browser-'));
  const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
  const port=reservation.address().port;await new Promise(r=>reservation.close(r));
  const base=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:String(port),DB_PATH:join(dir,'pruebas.sqlite')},stdio:['ignore','pipe','pipe']});
  let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  const closed=once(child,'close');
  const stop=async()=>{if(child.exitCode===null && child.signalCode===null)child.kill();await closed;await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200});};
  try{
    for(let i=0;i<100;i++){
      if(child.exitCode!==null)throw Error('Servidor terminó: '+log);
      try{if((await fetch(base,{signal:AbortSignal.timeout(1000)})).ok)return {base,stop};}catch{}
      await pause(200);
    }
    throw Error('No arrancó el servidor: '+log);
  }catch(e){await stop();throw e;}
}
function caso(id,titulo,fn){test(`${id} | ${titulo}`,{timeout:90000},async()=>{
  const srv=await iniciarServidor();const contexts=[];const pages=[];
  async function nuevaPagina(){const ctx=await browser.newContext({viewport:{width:1440,height:960}});contexts.push(ctx);const page=await ctx.newPage();pages.push(page);page.setDefaultTimeout(10000);await page.goto(srv.base);await visible(page.getByRole('heading',{name:'Ingresa a tu biblioteca'}));return page;}
  try{const page=await nuevaPagina();await fn(page,nuevaPagina);}
  catch(e){await mkdir('evidencias/capturas',{recursive:true});for(let i=0;i<pages.length;i++)await pages[i].screenshot({path:resolve('evidencias/capturas',`${id}-fallo-${i+1}.png`),fullPage:true}).catch(()=>{});throw e;}
  finally{try{for(const ctx of contexts)await ctx.close();}finally{await srv.stop();}}
});}
caso('WEB-01','Ingreso y cierre con los tres perfiles',async(p,nueva)=>{
 for(const [i,[code,rol]] of [['000900001','administrador'],['000900002','bibliotecario'],['000900003','estudiante']].entries()){
  const page=i===0?p:await nueva();await login(page,code);await visible(page.getByRole('heading',{name:'Panel de '+rol,exact:true}));await page.reload();await visible(page.getByRole('heading',{name:'Panel de '+rol,exact:true}));assert.equal(await page.locator('nav').count(),0);await page.getByRole('button',{name:'Cerrar sesión'}).click();await visible(page.getByRole('heading',{name:'Ingresa a tu biblioteca'}));
 }
});
caso('WEB-02','Rechazar credenciales incorrectas',async(p)=>{await login(p,'000900003','Incorrect1');await visible(p.getByText('ID o contraseña incorrectos.',{exact:true}));assert.equal(await p.locator('nav').count(),0);});
caso('CP-01-07','Contraseña oculta y alternancia voluntaria',async(p)=>{const input=p.getByPlaceholder('Tu contraseña');await input.fill(pass);assert.equal(await input.getAttribute('type'),'password');await p.getByRole('button',{name:'Mostrar contraseña'}).click();assert.equal(await input.getAttribute('type'),'text');await p.getByRole('button',{name:'Mostrar contraseña'}).click();assert.equal(await input.getAttribute('type'),'password');});
caso('CP-01-08','Campos obligatorios y formato del ID',async(p)=>{const id=p.getByPlaceholder('Ingresa tu ID'), clave=p.getByPlaceholder('Tu contraseña');assert.equal(await p.locator('form').evaluate(f=>f.checkValidity()),false);await id.fill('00090000A');assert.equal(await id.evaluate(e=>e.checkValidity()),false);await id.fill('000900003');assert.equal(await id.evaluate(e=>e.checkValidity()),true);assert.equal(await p.locator('form').evaluate(f=>f.checkValidity()),false);await clave.fill(pass);assert.equal(await p.locator('form').evaluate(f=>f.checkValidity()),true);});

caso('WEB-03','Importar padrón como bibliotecario y consultar estudiantes',async(p,nueva)=>{await login(p,'000900002');await visible(p.getByRole('heading',{name:'Padrón académico'}));await p.getByLabel('Archivo Excel').setInputFiles(resolve('tests/fixtures/padron_nuevo.xlsx'));await p.getByRole('button',{name:'Importar padrón'}).click();await visible(p.getByText('Nuevos: 1',{exact:false}));await visible(p.getByRole('cell',{name:'000900050',exact:true}));assert.equal(await p.getByRole('button',{name:'Desactivar',exact:true}).count(),0);const e=await nueva();await login(e,'000900003');await visible(e.getByRole('heading',{name:'Panel de estudiante'}));assert.equal(await e.getByRole('heading',{name:'Padrón académico'}).count(),0);});
caso('WEB-04','Desactivar y reactivar desde el panel administrativo',async(p,nueva)=>{await login(p,'000900001');const fila=p.getByRole('row').filter({has:p.getByRole('cell',{name:'000900004',exact:true})});await visible(fila);await fila.getByRole('button',{name:'Desactivar'}).click();await visible(fila.getByRole('cell',{name:'Inactivo',exact:true}));const e=await nueva();await login(e,'000900004');await visible(e.getByText('ID o contraseña incorrectos.',{exact:true}));await fila.getByRole('button',{name:'Reactivar'}).click();await visible(fila.getByRole('cell',{name:'Activo',exact:true}));await login(e,'000900004');await visible(e.getByRole('heading',{name:'Panel de estudiante'}));});

async function crearLibroWeb(p){await login(p,'000900002');await visible(p.getByRole('heading',{name:'Libros y ejemplares'}));await p.getByRole('button',{name:'Registrar libro',exact:true}).click();await p.getByLabel('Código del libro',{exact:true}).fill('LIB-901');await p.getByLabel('Título',{exact:true}).fill('Fundamentos de programación');await p.getByLabel('Autor 1',{exact:true}).fill('Ana Pérez');await p.getByRole('button',{name:'Añadir autor'}).click();await p.getByLabel('Autor 2',{exact:true}).fill('Luis Rojas');await p.getByLabel('Categoría',{exact:true}).selectOption('Ingeniería');await p.getByLabel('Cantidad de ejemplares').fill('3');await p.getByRole('button',{name:'Guardar libro',exact:true}).click();await visible(p.getByRole('heading',{name:'Fundamentos de programación'}));await visible(p.getByText('3 de 3 copias disponibles',{exact:true}));}
caso('WEB-05','Registrar libro con autores y tres ejemplares',async(p,nueva)=>{await crearLibroWeb(p);await visible(p.getByRole('cell',{name:'LIB-901-003',exact:true}));const a=await nueva();await login(a,'000900001');await visible(a.getByRole('heading',{name:'Fundamentos de programación'}));assert.equal(await a.getByRole('button',{name:'Registrar libro',exact:true}).count(),0);const e=await nueva();await login(e,'000900003');await visible(e.getByRole('heading',{name:'Panel de estudiante'}));assert.equal(await e.getByRole('heading',{name:'Libros y ejemplares'}).count(),0);});
caso('WEB-06','Cambiar ubicación y dar de baja una copia',async(p)=>{await crearLibroWeb(p);const row=p.getByRole('row').filter({has:p.getByRole('cell',{name:'LIB-901-001',exact:true})});await row.getByRole('button',{name:'Ubicación',exact:true}).click();await p.getByLabel('Sala',{exact:true}).fill('Sala A');await p.getByLabel('Estante',{exact:true}).fill('E-2');await p.getByLabel('Fila',{exact:true}).fill('F-1');await p.getByRole('button',{name:'Guardar ejemplar'}).click();await visible(row.getByRole('cell',{name:'Sala A / E-2 / F-1'}));await row.getByRole('button',{name:'Historial de ubicación'}).click();await visible(p.getByRole('heading',{name:'Historial de ubicación — LIB-901-001'}));await row.getByLabel('Estado de LIB-901-001').selectOption('baja');await visible(p.getByText('2 de 3 copias disponibles',{exact:true}));assert.equal(await row.getByRole('button',{name:'Ubicación',exact:true}).isDisabled(),true);});

// HU-04: conservar los ocho recorridos de regresión anteriores.
async function buscarWeb(p,q,categoria=''){
 await p.getByLabel('Buscar por título, autor o código',{exact:true}).fill(q);
 await p.getByLabel('Categoría del catálogo',{exact:true}).selectOption(categoria);
 const respuesta=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/catalogo'&&r.request().method()==='GET');
 await p.getByRole('button',{name:'Buscar',exact:true}).click();
 assert.equal((await respuesta).status(),200);
 await p.getByRole('status').filter({hasText:/libros? encontrados?/}).waitFor({state:'visible'});
}
caso('WEB-07','Buscar por título, código, segundo autor y categoría',async(p,nueva)=>{
 await crearLibroWeb(p);const e=await nueva();await login(e,'000900003');await visible(e.getByRole('heading',{name:'Catálogo de libros'}));await visible(e.getByText('3 de 3 copias disponibles',{exact:true}));
 for(const q of ['LIB-901','fundamentos','luis rojas']){await buscarWeb(e,q,'Ingeniería');await visible(e.getByRole('heading',{name:'Fundamentos de programación',exact:true}));assert.equal(await e.locator('.catalogo-ficha').count(),1);}
 await buscarWeb(e,'ZZ-NO-EXISTE');await visible(e.getByText('No se encontraron libros.',{exact:false}));await buscarWeb(e,'LIB-901','Literatura');await visible(e.getByText('No se encontraron libros.',{exact:false}));await e.getByRole('button',{name:'Limpiar',exact:true}).click();await visible(e.getByText('3 de 3 copias disponibles',{exact:true}));assert.equal(await e.getByRole('button',{name:'Registrar libro',exact:true}).count(),0);
});
caso('WEB-08','Disponibilidad al actualizar y recargar en pantalla pequeña',async(p,nueva)=>{
 await crearLibroWeb(p);const e=await nueva();await e.setViewportSize({width:390,height:844});await login(e,'000900003');await visible(e.getByText('3 de 3 copias disponibles',{exact:true}));
 await p.getByLabel('Estado de LIB-901-001',{exact:true}).selectOption('mantenimiento');await visible(p.getByText('2 de 3 copias disponibles',{exact:true}));await e.getByRole('button',{name:'Actualizar disponibilidad'}).click();await visible(e.getByText('2 de 3 copias disponibles',{exact:true}));
 await p.getByLabel('Estado de LIB-901-002',{exact:true}).selectOption('baja');await visible(p.getByText('1 de 3 copias disponibles',{exact:true}));await p.getByLabel('Estado de LIB-901-003',{exact:true}).selectOption('mantenimiento');await visible(p.getByText('0 de 3 copias disponibles',{exact:true}));await e.reload();await visible(e.getByText('No hay ejemplares disponibles.',{exact:true}));await visible(e.getByText('0 de 3 copias disponibles',{exact:true}));assert.ok(await e.locator('.panel-busqueda').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
});
