import {uno,varios,ejecutar,transaccion} from './db.js';
import {codigo,texto,entero,exigir,fechaHora} from './util.js';
export const CATEGORIAS = ['Ingeniería','Tecnología','Literatura','Negocios','Humanidades','Ciencias','Salud','Historia','Otros'];
const personal=['administrador','bibliotecario'];
export function registrarLibros(app,ruta){
  app.get('/api/libros',ruta(()=>varios('SELECT * FROM libros ORDER BY titulo,id').map(b=>{
    const ejemplares=varios('SELECT * FROM ejemplares WHERE libro_id=? ORDER BY codigo',b.id);
    const autores=varios('SELECT nombre FROM libro_autores WHERE libro_id=? ORDER BY posicion',b.id).map(x=>x.nombre);
    return {...b,autores,ejemplares,total:ejemplares.length,disponibles:ejemplares.filter(e=>e.estado==='disponible').length};
  }),true,personal));
  app.get('/api/libros/categorias',ruta(()=>CATEGORIAS,true,personal));
  function datosLibro(b) {
    const cod=codigo(b.codigo,'código del libro');
    exigir(cod.length<=24,'El código del libro no debe pasar de 24 caracteres.');
    const titulo=texto(b.titulo,'el título');
    // Se acepta autor (formato anterior) o autores (nuevo formulario).
    const recibidos=Array.isArray(b.autores)?b.autores:[b.autor];
    exigir(recibidos.length>=1 && recibidos.length<=20,'Ingresa entre 1 y 20 autores.');
    const autores=recibidos.map((a,i)=>texto(a,`el autor ${i+1}`,2,120));
    exigir(new Set(autores.map(a=>a.toLocaleLowerCase('es-PE'))).size===autores.length,
      'No repitas un mismo autor en el libro.');
    const autor=autores.join('; '); // Campo histórico para compatibilidad.
    exigir(CATEGORIAS.includes(b.categoria),'Selecciona una categoría válida.');
    let anio=null;
    if (b.anio!=='' && b.anio!==null && b.anio!==undefined) anio=entero(b.anio,'Año',1000,new Date().getFullYear()+1);
    const descripcion=b.descripcion?texto(b.descripcion,'la descripción',1,500):'';
    return {cod,titulo,autor,autores,categoria:b.categoria,anio,descripcion};
  }
  function guardarAutores(libroId, autores) {
    ejecutar('DELETE FROM libro_autores WHERE libro_id=?',libroId);
    autores.forEach((nombre,i)=>ejecutar('INSERT INTO libro_autores(libro_id,posicion,nombre) VALUES(?,?,?)',libroId,i+1,nombre));
  }
  app.post('/api/libros',ruta((_s,_r,req)=>transaccion(()=>{
    const b=req.body,d=datosLibro(b),cantidad=entero(b.cantidad,'Cantidad de ejemplares',1,100);
    exigir(!uno('SELECT id FROM libros WHERE codigo=?',d.cod),'Ya existe un libro con ese código.',409);
    const r=ejecutar('INSERT INTO libros(codigo,titulo,autor,categoria,anio,descripcion) VALUES(?,?,?,?,?,?)',
      d.cod,d.titulo,d.autor,d.categoria,d.anio,d.descripcion);
    const libroId=Number(r.lastInsertRowid);
    guardarAutores(libroId,d.autores);
    for(let n=1;n<=cantidad;n++)
      ejecutar('INSERT INTO ejemplares(libro_id,codigo) VALUES(?,?)',libroId,d.cod+'-'+String(n).padStart(3,'0'));
    return {id:libroId};
  }),true,['bibliotecario']));
  app.put('/api/libros/:id',ruta((_s,_r,req)=>transaccion(()=>{
    const l=uno('SELECT id FROM libros WHERE id=?',req.params.id);
    exigir(l,'Libro no encontrado.',404);
    const d=datosLibro(req.body);
    exigir(!uno('SELECT id FROM libros WHERE codigo=? AND id<>?',d.cod,l.id),'Ya existe otro libro con ese código.',409);
    ejecutar('UPDATE libros SET codigo=?,titulo=?,autor=?,categoria=?,anio=?,descripcion=? WHERE id=?',
      d.cod,d.titulo,d.autor,d.categoria,d.anio,d.descripcion,l.id);
    guardarAutores(l.id,d.autores);
  }),true,['bibliotecario']));
  app.post('/api/libros/:id/ejemplares',ruta((_s,_r,req)=>transaccion(()=>{
    const l=uno('SELECT id FROM libros WHERE id=?',req.params.id);
    exigir(l,'Libro no encontrado.',404);
    const cod=codigo(req.body.codigo,'código de ejemplar');
    exigir(!uno('SELECT id FROM ejemplares WHERE codigo=?',cod),'Ese código de ejemplar ya existe.',409);
    ejecutar('INSERT INTO ejemplares(libro_id,codigo) VALUES(?,?)',l.id,cod);
  }),true,['bibliotecario']));
  // Cada copia puede corregir su código, sin alterar préstamos ni reservas activos.
  app.put('/api/ejemplares/:id',ruta((_s,_r,req)=>transaccion(()=>{
    const e=uno('SELECT * FROM ejemplares WHERE id=?',req.params.id);
    exigir(e,'Ejemplar no encontrado.',404);
    exigir(!['prestado','reservado'].includes(e.estado),
      'No se puede modificar el código de una copia prestada o reservada.',409);
    const cod=codigo(req.body.codigo,'código de ejemplar');
    exigir(!uno('SELECT id FROM ejemplares WHERE codigo=? AND id<>?',cod,e.id),
      'Ya existe un ejemplar con ese código.',409);
    ejecutar('UPDATE ejemplares SET codigo=? WHERE id=?',cod,e.id);
  }),true,['bibliotecario']));
  app.patch('/api/ejemplares/:id/estado',ruta((_s,_r,req)=>transaccion(()=>{
    const e=uno('SELECT * FROM ejemplares WHERE id=?',req.params.id);
    exigir(e,'Ejemplar no encontrado.',404);
    exigir(['disponible','mantenimiento','baja'].includes(req.body.estado),'Elige un estado válido.');
    exigir(!['reservado','prestado'].includes(e.estado),'No se puede cambiar un ejemplar reservado o prestado.',409);
    ejecutar('UPDATE ejemplares SET estado=? WHERE id=?',req.body.estado,e.id);
  }),true,['bibliotecario']));

  app.patch('/api/ejemplares/:id/ubicacion',ruta(({u},_res,req)=>transaccion(()=>{
    const e=uno('SELECT * FROM ejemplares WHERE id=?',req.params.id);exigir(e,'Ejemplar no encontrado.',404);
    const sala=texto(req.body.sala,'sala',2,70),estante=texto(req.body.estante,'estante',1,30),fila=texto(req.body.fila,'fila',1,30);
    exigir(!['baja'].includes(e.estado),'No se puede modificar la ubicación de un ejemplar dado de baja.',409);
    if(e.sala!==sala||e.estante!==estante||e.fila!==fila){
      ejecutar('UPDATE ejemplares SET sala=?,estante=?,fila=? WHERE id=?',sala,estante,fila,e.id);
      ejecutar(`INSERT INTO ejemplares_ubicaciones(ejemplar_id,sala_anterior,estante_anterior,fila_anterior,sala_nueva,estante_nuevo,fila_nueva,responsable_id,fecha)
        VALUES(?,?,?,?,?,?,?,?,?)`,e.id,e.sala,e.estante,e.fila,sala,estante,fila,u.id,fechaHora());
    }
  }),true,['bibliotecario']));
  app.get('/api/ejemplares/:id/ubicaciones',ruta((_u,_res,req)=>varios(`SELECT h.*,a.codigo AS responsable FROM ejemplares_ubicaciones h
    JOIN usuarios a ON a.id=h.responsable_id WHERE ejemplar_id=? ORDER BY h.id DESC`,req.params.id),true,personal));

}
