import {createHash,randomBytes} from 'node:crypto';
import {uno,varios,ejecutar,transaccion} from './db.js';
import {leerXLSX} from './xlsx_padron.js';
import {exigir,correoEstudiante,idUsuario,texto,entero,cifrar,fechaHora} from './util.js';

const personal=['administrador','bibliotecario'];
const checksum=s=>createHash('sha256').update(s).digest('hex');
// Padrón exclusivo Excel XLSX; la lectura ocurre en xlsx_padron.js.
function validarPeriodo(v){const s=String(v||'').trim().toUpperCase();exigir(/^20\d{2}-(I|II|III)$/.test(s),'Usa un período válido como 2027-I.');return s;}
const normalizar=s=>String(s||'').trim().toLocaleLowerCase('es');
function analizarPadron(excelBase64,periodo){
  const rows=leerXLSX(excelBase64), repetidos=new Set(), correos=new Set();
  const carreras=varios('SELECT * FROM carreras');
  const resultado=rows.map((raw,index)=>{
    const linea=raw.__fila??index+2, problemas=[]; let cod,nombres,apellidos,mail,carrera,ciclo;
    try {cod=idUsuario(raw.codigo);nombres=texto(raw.nombres,'nombres',2,80);apellidos=texto(raw.apellidos,'apellidos',2,80);
      mail=correoEstudiante(raw.correo,nombres,apellidos);
      carrera=carreras.find(c=>normalizar(c.nombre)===normalizar(raw.carrera));
      exigir(carrera,`La carrera «${raw.carrera||''}» no existe en el catálogo.`);
      ciclo=entero(raw.ciclo,'Ciclo',1,carrera.ciclos);
      if(repetidos.has(cod))problemas.push('Código repetido en el archivo.');
      if(correos.has(mail))problemas.push('Correo repetido en el archivo.');
      repetidos.add(cod);correos.add(mail);
      // El código es único en toda la base (también frente a cuentas de personal).
      const cuentaPorCodigo=uno('SELECT * FROM usuarios WHERE codigo=?',cod);
      if(cuentaPorCodigo && cuentaPorCodigo.rol!=='estudiante') problemas.push('Código ya utilizado por una cuenta del personal.');
      const u=cuentaPorCodigo?.rol==='estudiante'?cuentaPorCodigo:null;
      const cuentaPorCorreo=uno('SELECT id,codigo FROM usuarios WHERE correo=?',mail);
      if(cuentaPorCorreo && cuentaPorCorreo.id!==u?.id) problemas.push('Correo ya asignado a otro código de usuario.');
      const cambios=u?['nombres','apellidos','correo','carrera_id','ciclo'].filter(k=>String(u[k])!==String(({nombres,apellidos,correo:mail,carrera_id:carrera.id,ciclo})[k])):[];
      return {linea,codigo:cod,nombres,apellidos,correo:mail,carrera:carrera.nombre,carrera_id:carrera.id,ciclo,anterior:u?.ciclo??null,usuario_id:u?.id??null,accion:problemas.length?'error':!u?'crear':cambios.length?'actualizar':'sin_cambios',problemas,cambios};
    }catch(e){problemas.push(e.message);return {linea,codigo:raw.codigo||'',accion:'error',problemas}}
  });
  return {periodo,huellas:checksum(JSON.stringify(rows.map(({__fila,...d})=>d))),filas:resultado,resumen:{total:resultado.length,nuevos:resultado.filter(r=>r.accion==='crear').length,actualizar:resultado.filter(r=>r.accion==='actualizar').length,sin_cambios:resultado.filter(r=>r.accion==='sin_cambios').length,errores:resultado.filter(r=>r.accion==='error').length}};
}
function historialAlumno(u,antes,despues,actor,periodo,fuente,lote=null,motivo='Actualización académica'){
  if(!antes || ['carrera_id','ciclo','nombres','apellidos','correo'].some(k=>String(antes[k])!==String(despues[k]))){
    ejecutar(`INSERT INTO estudiantes_cambios(estudiante_id,periodo,fuente,lote_id,carrera_anterior,carrera_nueva,ciclo_anterior,ciclo_nuevo,datos_anteriores,datos_nuevos,motivo,modificado_por,fecha)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,u,periodo,fuente,lote,antes?.carrera_id??null,despues.carrera_id,antes?.ciclo??null,despues.ciclo,
      antes?JSON.stringify({nombres:antes.nombres,apellidos:antes.apellidos,correo:antes.correo}):null,
      JSON.stringify({nombres:despues.nombres,apellidos:despues.apellidos,correo:despues.correo}),motivo,actor,fechaHora());
  }
}
export function registrarPadron(app,ruta){
  app.post('/api/padron/vista-previa',ruta(({u},_res,req)=>{
    const periodo=validarPeriodo(req.body.periodo), excel=req.body.excel;
    return analizarPadron(excel,periodo);
  },true,personal));
  app.post('/api/padron/aplicar',ruta(({u},_res,req)=>transaccion(()=>{
    const periodo=validarPeriodo(req.body.periodo), excel=req.body.excel;
    const ver=analizarPadron(excel,periodo);
    if(ver.resumen.errores){
      const detalles=ver.filas.filter(r=>r.accion==='error').slice(0,6)
        .map(r=>`Fila ${r.linea}: ${r.problemas.join('; ')}`).join(' | ');
      const e=new Error(`No se importó ningún estudiante. Corrige ${ver.resumen.errores} fila(s): ${detalles}`);
      e.status=409;throw e;
    }
    exigir(!uno('SELECT id FROM padron_lotes WHERE hash=? AND periodo=?',ver.huellas,periodo),
      'Este mismo archivo ya se aplicó para el período indicado.',409);
    const lote=Number(ejecutar('INSERT INTO padron_lotes(periodo,hash,total,creado_por,fecha) VALUES(?,?,?,?,?)',
      periodo,ver.huellas,ver.resumen.total,u.id,fechaHora()).lastInsertRowid);
    for(const r of ver.filas){
      if(r.accion==='sin_cambios')continue;
      const d={carrera_id:r.carrera_id,ciclo:r.ciclo,nombres:r.nombres,apellidos:r.apellidos,correo:r.correo};
      if(r.accion==='crear'){
        const aleatoria=randomBytes(20).toString('hex');
        const id=Number(ejecutar(`INSERT INTO usuarios(codigo,nombres,apellidos,correo,clave,rol,carrera_id,ciclo,activo)
          VALUES(?,?,?,?,?,'estudiante',?,?,1)`,r.codigo,r.nombres,r.apellidos,r.correo,cifrar(aleatoria),r.carrera_id,r.ciclo).lastInsertRowid);
        historialAlumno(id,null,d,u.id,periodo,'padron',lote,'Alta académica desde padrón; clave local pendiente de asignación (HU-09)');
      }else{
        const anterior=uno('SELECT * FROM usuarios WHERE id=?',r.usuario_id);
        ejecutar('UPDATE usuarios SET nombres=?,apellidos=?,correo=?,carrera_id=?,ciclo=? WHERE id=?',r.nombres,r.apellidos,r.correo,r.carrera_id,r.ciclo,r.usuario_id);
        historialAlumno(r.usuario_id,anterior,d,u.id,periodo,'padron',lote);
      }
    }
    return {lote_id:lote,resumen:ver.resumen,nota:'Estudiantes nuevos activos en el padrón. El acceso web queda pendiente de asignación de clave local en HU-09. No se desactivan alumnos ausentes.'};
  }),true,personal));
  app.get('/api/padron/lotes',ruta(()=>varios(`SELECT p.id,p.periodo,p.total,p.fecha,u.codigo AS responsable
    FROM padron_lotes p JOIN usuarios u ON u.id=p.creado_por ORDER BY p.id DESC LIMIT 80`),true,personal));
  app.get('/api/estudiantes/:id/cambios',ruta((_u,_res,req)=>varios(`SELECT h.*,u.codigo AS responsable
    FROM estudiantes_cambios h JOIN usuarios u ON u.id=h.modificado_por WHERE h.estudiante_id=? ORDER BY h.id DESC`,req.params.id),true,personal));

  app.get('/api/estudiantes',ruta(()=>varios(`SELECT u.id,u.codigo,u.nombres,u.apellidos,u.correo,u.activo,u.carrera_id,u.ciclo,c.nombre AS carrera FROM usuarios u LEFT JOIN carreras c ON c.id=u.carrera_id WHERE u.rol='estudiante' ORDER BY u.codigo`),true,personal));
  app.post('/api/estudiantes',ruta(()=>exigir(false,'Registra estudiantes importando el padrón académico.',403),true,personal));
  app.put('/api/estudiantes/:id',ruta(()=>exigir(false,'Actualiza los datos académicos mediante el padrón.',403),true,personal));
  app.patch('/api/estudiantes/:id/estado',ruta((_ses,_res,req)=>transaccion(()=>{
    exigir(typeof req.body.activo==='boolean','El estado debe ser activo o inactivo.');
    const u=uno("SELECT id FROM usuarios WHERE id=? AND rol='estudiante'",req.params.id);
    exigir(u,'Estudiante no encontrado.',404);
    if(!req.body.activo) ejecutar('DELETE FROM sesiones WHERE usuario_id=?',u.id);
    ejecutar('UPDATE usuarios SET activo=? WHERE id=?',req.body.activo?1:0,u.id);
    return {ok:true};
  }),true,['administrador']));
}
