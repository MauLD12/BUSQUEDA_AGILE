import React,{useEffect,useState,useRef} from 'react';
import {Search,BookOpen,RefreshCw} from 'lucide-react';

export function Busqueda({api}){
  const [q,setQ]=useState(''),[categoria,setCategoria]=useState('');
  const [datos,setDatos]=useState(null),[error,setError]=useState(''),[cargando,setCargando]=useState(true);
  const [aplicados,setAplicados]=useState({q:'',categoria:''});
  const version=useRef(0);
  useEffect(()=>{
    const actual=++version.current;
    setCargando(true);setError('');setDatos(null);
    const params=new URLSearchParams(aplicados);
    api('/catalogo?'+params.toString()).then(r=>{if(version.current===actual)setDatos(r)})
      .catch(e=>{if(version.current===actual)setError(e.message)})
      .finally(()=>{if(version.current===actual)setCargando(false)});
    return ()=>{version.current++};
  },[api,aplicados]);
  const [categorias,setCategorias]=useState([]);
  useEffect(()=>{if(datos)setCategorias(datos.categorias)},[datos]);
  function buscar(e){e.preventDefault();setAplicados({q:q.trim(),categoria})}
  function limpiar(){setQ('');setCategoria('');setAplicados({q:'',categoria:''})}
  return <section className="panel-busqueda" aria-labelledby="catalogo-titulo">
    <div className="catalogo-cabecera"><div><h2 id="catalogo-titulo"><BookOpen size={24}/> Catálogo de libros</h2><p>Encuentra material por título, autor o código y consulta sus copias disponibles.</p></div><button type="button" className="boton secundario" onClick={()=>setAplicados({...aplicados})} disabled={cargando}><RefreshCw size={16}/> Actualizar disponibilidad</button></div>
    <form className="catalogo-filtros" onSubmit={buscar}>
      <label className="campo"><span>Buscar por título, autor o código</span><input aria-label="Buscar por título, autor o código" value={q} maxLength={200} onChange={e=>setQ(e.target.value)} placeholder="Ej. Inteligencia artificial"/></label>
      <label className="campo"><span>Categoría</span><select aria-label="Categoría del catálogo" value={categoria} onChange={e=>setCategoria(e.target.value)}><option value="">Todas las categorías</option>{categorias.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
      <div className="catalogo-acciones"><button className="boton" type="submit"><Search size={16}/> Buscar</button><button className="boton secundario" type="button" onClick={limpiar}>Limpiar</button></div>
    </form>
    {cargando&&<p role="status">Consultando catálogo…</p>}
    {error&&<p role="alert" className="aviso error">{error}</p>}
    {datos&&<><p role="status" className="texto-apagado">{datos.libros.length} {datos.libros.length===1?'libro encontrado':'libros encontrados'}</p>
      {datos.libros.length===0?<div className="catalogo-vacio">No se encontraron libros. Prueba con otros términos o categorías.</div>:<div className="catalogo-resultados">{datos.libros.map(l=><article className="catalogo-ficha" key={l.id} aria-label={l.titulo}>
        <span className="catalogo-codigo">{l.codigo} · {l.categoria}</span><h3>{l.titulo}</h3><p>{l.autores.join(', ')}</p>{l.anio&&<p className="texto-apagado">Año: {l.anio}</p>}{l.descripcion&&<p>{l.descripcion}</p>}
        <div className={'catalogo-stock '+(l.disponibles?'hay-stock':'sin-stock')}>{l.disponibles} de {l.total} copias disponibles</div>{l.disponibles===0&&<p className="texto-apagado">No hay ejemplares disponibles.</p>}
      </article>)}</div>}
    </>}
  </section>
}
