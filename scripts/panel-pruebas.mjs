import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const escape = v => String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const decode = v => v.replace(/&(amp|lt|gt|quot|apos|#39);/g,(_,s)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",'#39':"'"})[s]);
export function panel({xmlPath,htmlPath,title,exitCode,scope}) {
 const xml=existsSync(xmlPath)?readFileSync(xmlPath,'utf8'):'';
 const stats={}; for(const k of ['tests','pass','fail','cancelled','skipped','todo']) {const m=xml.match(new RegExp(`<!-- ${k} (\\d+) -->`)); stats[k]=m?Number(m[1]):null;}
 const complete=Object.values(stats).every(v=>v!==null);
 const rows=[];
 for(const m of xml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)){
   const name=decode(m[1].match(/\bname="([^"]*)"/)?.[1]||'Sin nombre');
   const status=/<(?:failure|error)\b/.test(m[2]||'')?'Fallido':/<skipped\b/.test(m[2]||'')?'Omitido':'Aprobado';
   rows.push({name,status,time:m[1].match(/\btime="([^"]*)"/)?.[1]||''});
 }
 const good=complete&&stats.tests>0&&stats.pass===stats.tests&&exitCode===0;
 const percent=complete&&stats.tests?100*stats.pass/stats.tests:0;
 const status=good?'Todas las pruebas de esta ejecución aprobadas':'Ejecución incompleta o con fallos';
 writeFileSync(htmlPath,`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title><style>body{font:16px system-ui,sans-serif;color:#172b42;background:#f0f4f8;margin:0}main{max-width:1040px;margin:28px auto;padding:28px;background:white;border:1px solid #d6dfe8;border-radius:12px}h1{font-size:26px;margin:0 0 8px}p{line-height:1.5}.meta{color:#52677d;font-size:14px}.bar{height:22px;background:#e3e9ef;border-radius:5px;overflow:hidden}.fill{height:100%;background:${good?'#16803c':'#a66a12'};width:${Math.max(0,Math.min(100,percent))}%}.cards{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0}.cards div{border:1px solid #d6dfe8;border-radius:6px;padding:12px;flex:1;min-width:90px}.cards b{font-size:24px;display:block}table{border-collapse:collapse;width:100%;font-size:14px}td,th{text-align:left;padding:10px;border-bottom:1px solid #e0e6ee}th{background:#163653;color:white}.aprobado{color:#16773b}.fallido{color:#b42318}.omitido{color:#946014}@media(max-width:600px){main{margin:8px;padding:14px}}</style></head><body><main><h1>${escape(title)}</h1><p>${escape(scope)}</p><p class="meta">Node ${escape(process.version)} · ${escape(new Date().toISOString())} · Código de salida: ${escape(exitCode)}</p><h2>${escape(status)}</h2><div class="bar"><div class="fill"></div></div><p>${complete?percent.toFixed(1)+'% aprobadas':'No hay resumen XML completo'}</p><div class="cards">${[['Total','tests'],['Aprobadas','pass'],['Fallidas','fail'],['Canceladas','cancelled'],['Omitidas','skipped'],['TODO','todo']].map(([label,k])=>`<div><b>${stats[k]??'—'}</b>${label}</div>`).join('')}</div><p class="meta">Fuente: reporte JUnit de node:test. Los fallos de carga pueden aparecer como eventos de prueba, no como defectos funcionales individuales. Los casos CP-01-01 a CP-01-06 se ejecutan por HTTP y los CP-01-07 a CP-01-08 en el navegador.</p><table><thead><tr><th>Prueba ejecutada</th><th>Resultado</th><th>Tiempo (s)</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${escape(r.name)}</td><td class="${r.status.toLowerCase()}">${escape(r.status)}</td><td>${escape(r.time)}</td></tr>`).join('')}</tbody></table></main></body></html>`);
}
