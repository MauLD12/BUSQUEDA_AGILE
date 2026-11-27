import { varios } from './db.js';
import { exigir } from './util.js';
import { CATEGORIAS } from './libros.js';

export function normalizar(valor){
  return String(valor ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es-PE').trim().replace(/\s+/g,' ');
}
export function filtrarCatalogo(libros,q='',categoria=''){
  exigir(typeof q==='string' && q.length<=200,'La búsqueda admite hasta 200 caracteres.');
  exigir(typeof categoria==='string' && (!categoria || CATEGORIAS.includes(categoria)),'Selecciona una categoría válida.');
  const clave=normalizar(q);
  return libros.filter(l=>(!categoria||l.categoria===categoria)&&(!clave||[l.codigo,l.titulo,...l.autores].some(v=>normalizar(v).includes(clave))));
}
export function consultarCatalogo(q='',categoria=''){
  const libros=varios(`SELECT l.id,l.codigo,l.titulo,l.categoria,l.anio,l.descripcion,
    COUNT(e.id) AS total, COUNT(CASE WHEN e.estado='disponible' THEN 1 END) AS disponibles
    FROM libros l LEFT JOIN ejemplares e ON e.libro_id=l.id GROUP BY l.id ORDER BY l.titulo COLLATE NOCASE,l.id`);
  const autores=new Map();
  for(const a of varios('SELECT libro_id,nombre FROM libro_autores ORDER BY libro_id,posicion')){
    if(!autores.has(a.libro_id))autores.set(a.libro_id,[]);
    autores.get(a.libro_id).push(a.nombre);
  }
  return filtrarCatalogo(libros.map(l=>({...l,autores:autores.get(l.id)||[]})),q,categoria);
}
export function registrarBusqueda(app,ruta){
  app.get('/api/catalogo',ruta((_ses,res,req)=>{
    res.set('Cache-Control','no-store');
    return {libros:consultarCatalogo(req.query.q??'',req.query.categoria??''),categorias:CATEGORIAS};
  },true,['estudiante']));
}
