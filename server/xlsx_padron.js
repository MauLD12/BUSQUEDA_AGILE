// Lectura restringida del padrón XLSX (Office Open XML) sin dependencias externas.
// Se interpreta SOLO la hoja "Padron" y NO se ejecutan fórmulas ni macros.
import {inflateRawSync} from 'node:zlib';
import {exigir, error} from './util.js';

const MAX_BYTES=5_000_000;
const MAX_XML_BYTES=12_000_000;
const MAX_FILAS=2000;
const COLUMNAS=['codigo','nombres','apellidos','correo','carrera','ciclo'];
const decodificarXML=s=>String(s||'').replace(/&#(x[\da-f]+|\d+);|&(amp|lt|gt|quot|apos);/gi,(_todo,num,nombre)=>{
  if(num){const cp=num.toLowerCase().startsWith('x')?parseInt(num.slice(1),16):parseInt(num,10);return cp>=0&&cp<=0x10ffff?String.fromCodePoint(cp):'';}
  return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[nombre.toLowerCase()];
});
const attrs=etiqueta=>Object.fromEntries([...etiqueta.matchAll(/([\w:.-]+)\s*=\s*(['"])(.*?)\2/g)].map(m=>[m[1],decodificarXML(m[3])]));
function textoXml(xml,etiqueta){const m=xml.match(new RegExp(`<(?:\\w+:)?${etiqueta}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:\\w+:)?${etiqueta}>`));return m?decodificarXML(m[1]):'';}
function cadenaCelda(xml){return [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m=>decodificarXML(m[1])).join('');}

function extraerXMLs(buffer){
  exigir(Buffer.isBuffer(buffer)&&buffer.length>100&&buffer.length<=MAX_BYTES,'El archivo Excel debe ser .xlsx y pesar máximo 5 MB.');
  const desde=Math.max(0,buffer.length-65557);let eocd=-1;
  for(let i=buffer.length-22;i>=desde;i--)if(buffer.readUInt32LE(i)===0x06054b50){eocd=i;break;}
  exigir(eocd>=0,'Excel inválido: no se encontró el directorio del archivo XLSX.');
  const total=buffer.readUInt16LE(eocd+10),size=buffer.readUInt32LE(eocd+12),offset=buffer.readUInt32LE(eocd+16);
  exigir(total>0&&total<=1500&&offset+size<=buffer.length,'Excel inválido o demasiado grande.');
  const entradas=new Map();let pos=offset;
  for(let i=0;i<total;i++){
    exigir(pos+46<=buffer.length&&buffer.readUInt32LE(pos)===0x02014b50,'Excel inválido: directorio comprimido dañado.');
    const tipo=buffer.readUInt16LE(pos+10),comprimido=buffer.readUInt32LE(pos+20),expandido=buffer.readUInt32LE(pos+24);
    const nombreLen=buffer.readUInt16LE(pos+28),extra=buffer.readUInt16LE(pos+30),coment=buffer.readUInt16LE(pos+32),local=buffer.readUInt32LE(pos+42);
    const nombre=buffer.toString('utf8',pos+46,pos+46+nombreLen);
    exigir(!/vbaProject|\.bin$/i.test(nombre),'No se aceptan macros ni libros con código ejecutable.');
    exigir(!nombre.startsWith('/')&&!nombre.includes('..'),'Excel inválido: ruta interna incorrecta.');
    if(/^(xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[\w.-]+\.xml)|\[Content_Types\]\.xml)$/.test(nombre)){
      exigir(expandido<=MAX_XML_BYTES,'Excel inválido: una hoja es demasiado grande.');
      exigir(local+30<=buffer.length&&buffer.readUInt32LE(local)===0x04034b50,'Excel inválido: estructura de compresión.');
      const inicio=local+30+buffer.readUInt16LE(local+26)+buffer.readUInt16LE(local+28);
      exigir(inicio+comprimido<=buffer.length,'Excel truncado.');
      let xml;
      try {xml=tipo===0?buffer.subarray(inicio,inicio+comprimido):tipo===8?inflateRawSync(buffer.subarray(inicio,inicio+comprimido),{maxOutputLength:MAX_XML_BYTES}):null;}
      catch{error('El archivo Excel está dañado o usa una compresión no compatible.');}
      exigir(xml&&xml.length===expandido,'Excel inválido: tamaño interno incorrecto.');
      entradas.set(nombre,xml.toString('utf8'));
    }
    pos+=46+nombreLen+extra+coment;
  }
  return entradas;
}

export function leerXLSX(base64){
  exigir(typeof base64==='string' && base64.length>30 && base64.length<MAX_BYTES*1.4 && /^[\w+/]+={0,2}$/.test(base64),'Debes seleccionar un archivo Excel .xlsx válido.');
  const bytes=Buffer.from(base64,'base64');
  exigir(bytes.subarray(0,2).toString()==='PK','Se requiere un archivo Excel .xlsx auténtico, no CSV renombrado.');
  const xmls=extraerXMLs(bytes), libro=xmls.get('xl/workbook.xml'), rels=xmls.get('xl/_rels/workbook.xml.rels');
  exigir(libro&&rels,'El archivo no contiene un libro Excel válido.');
  const hojas=[...libro.matchAll(/<(?:\w+:)?sheet\s([^>]*?)\/?\s*>/g)].map(m=>attrs(m[1]));
  const hoja=hojas.find(x=>x.name==='Padron');
  exigir(hoja,'El Excel debe contener una hoja llamada Padron (sin tilde).');
  const relacion=hoja['r:id'];exigir(relacion,'No se pudo identificar la hoja Padron.');
  const enlaces=[...rels.matchAll(/<Relationship\s([^>]*?)\/?\s*>/g)].map(m=>attrs(m[1]));
  const destino=enlaces.find(x=>x.Id===relacion)?.Target;
  exigir(destino && !destino.includes('..') && !destino.includes('://'),'No se pudo encontrar la hoja Padron.');
  const ruta=destino.startsWith('/xl/')?destino.slice(1):destino.startsWith('xl/')?destino:'xl/'+destino.replace(/^\//,'');
  const xml=xmls.get(ruta);
  exigir(xml,'El Excel no contiene los datos de la hoja Padron.');
  const shared=xmls.get('xl/sharedStrings.xml')||'';
  const cadenas=[...shared.matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m=>cadenaCelda(m[1].replace(/<rPh\b[^>]*>[\s\S]*?<\/rPh>/g,'')));
  const celdas=[];
  for(const rm of xml.matchAll(/<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>/g)){
    const r=Number(attrs(rm[1]).r||celdas.length+1);
    exigir(r>=1&&r<=100000,'Excel inválido: número de fila fuera de rango.');
    const datos={};
    for(const cm of rm[2].matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/\s*>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)){
      const a=attrs(cm[1]);const col=/^([A-Z]+)\d+$/i.exec(a.r||'')?.[1]?.toUpperCase();if(!col)continue;
      const cuerpo=cm[2]||'';
      exigir(!/<(?:\w+:)?f(?:\s|>)/.test(cuerpo),`Fila ${r}: el padrón no debe contener fórmulas. Copia sus valores antes de importarlo.`);
      let valor='';
      if(a.t==='inlineStr')valor=cadenaCelda(cuerpo);
      else {const raw=textoXml(cuerpo,'v');valor=a.t==='s'?cadenas[Number(raw)]??'':raw;}
      // Solo texto/números visibles; no convertir fechas, booleanos ni resultados de error.
      exigir(!['e','b','d'].includes(a.t),`Fila ${r}: hay una celda incompatible en ${col}.`);
      datos[col]=String(valor).trim();
    }
    if(Object.values(datos).some(Boolean))celdas.push({fila:r,datos});
  }
  exigir(celdas.length>=2,'El Excel necesita cabeceras en la fila 1 y al menos un estudiante.');
  exigir(celdas[0].fila===1,'Las cabeceras deben estar en la primera fila de la hoja Padron.');
  const cab=Object.fromEntries(COLUMNAS.map((_,i)=>[String.fromCharCode(65+i),COLUMNAS[i]]));
  const normalizar=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'_');
  for(const [col,esperada] of Object.entries(cab))exigir(normalizar(celdas[0].datos[col])===esperada,`En ${col}1 debe decir «${esperada}». Revisa las 6 cabeceras del Excel.`);
  exigir(!Object.entries(celdas[0].datos).some(([k,v])=>!Object.hasOwn(cab,k)&&v),'El padrón solo admite las seis columnas indicadas (A a F).');
  const registros=celdas.slice(1);exigir(registros.length<=MAX_FILAS,'Importa como máximo 2000 estudiantes por archivo Excel.');
  return registros.map(({fila,datos})=>({__fila:fila,...Object.fromEntries(Object.entries(cab).map(([letra,nombre])=>[nombre,datos[letra]||'']))}));
}
