import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BookOpen, LogOut, AlertCircle, ArrowRight, Eye } from 'lucide-react';
import './styles.css';
import { Padron } from './padron.jsx';
import { Libros } from './libros.jsx';
import { Busqueda } from './busqueda.jsx';

let csrf = '';
async function api(url, metodo='GET', datos) {
  const r = await fetch('/api'+url, {
    method:metodo, credentials:'same-origin',
    headers: {'Content-Type':'application/json', ...(metodo!=='GET'?{'X-CSRF-Token':csrf}:{})},
    ...(datos!==undefined?{body:JSON.stringify(datos)}:{})
  });
  let respuesta = {};
  try { respuesta = await r.json(); } catch {}
  if (!r.ok) throw new Error(respuesta.error || 'No se pudo completar la operación.');
  return respuesta;
}
const nombreCompleto = u => [u?.nombres,u?.apellidos].filter(Boolean).join(' ');
function Boton({children,secundario=false,...props}) { return <button className={'boton '+(secundario?'secundario':'')} {...props}>{children}</button>; }
function Campo({label,children,ayuda}) { return <label className="campo"><span>{label}</span>{children}{ayuda&&<small>{ayuda}</small>}</label>; }
function Login({alEntrar}) {
  const [usuario,setUsuario]=useState('');const [clave,setClave]=useState('');
  const [ver,setVer]=useState(false);const [error,setError]=useState('');const [cargando,setCargando]=useState(false);
  async function ingresar(e){e.preventDefault();setError('');setCargando(true);
    try{const r=await api('/login','POST',{usuario,clave});csrf=r.csrf;alEntrar(r.usuario)}
    catch(err){setError(err.message)}finally{setCargando(false)}
  }
  return <main className="acceso">
    <section className="acceso-lado"><div className="marca-blanca"><BookOpen size={28}/> BIBLIOTECA <b>UPAO</b></div>
      <div className="acceso-texto">
        <h1>Bienvenido a tu biblioteca.</h1>
        <p>Accede con tu ID y contraseña asignada para este sistema.</p>
      </div>
      <div className="dibujo-libros"><div className="libro-lomo lomo-uno">UPAO</div><div className="libro-lomo lomo-dos">INGENIERÍA</div><div className="libro-lomo lomo-tres">LECTURA</div><div className="libro-lomo lomo-cuatro">CIENCIA</div></div>
      
    </section>
    <section className="acceso-formulario"><div className="login-caja">
      <div className="login-icono"><BookOpen size={30}/></div>
      <span className="texto-apagado">Bienvenido de nuevo</span><h2>Ingresa a tu biblioteca</h2>
      <p className="texto-apagado">Ingresa con tu ID de 9 dígitos, comenzando con 000.</p>
      <form onSubmit={ingresar}>
        <Campo label="ID de usuario"><input autoFocus autoComplete="username" type="text" inputMode="numeric" minLength={9} maxLength={9} pattern="000[0-9]{6}" title="9 dígitos, comenzando con 000" value={usuario} onChange={e=>setUsuario(e.target.value)} placeholder="Ingresa tu ID" required/></Campo>
        <Campo label="Contraseña"><div className="campo-clave"><input value={clave} onChange={e=>setClave(e.target.value)} autoComplete="current-password" type={ver?'text':'password'} placeholder="Tu contraseña" minLength={8} maxLength={10} required/><button type="button" onClick={()=>setVer(!ver)} aria-label="Mostrar contraseña"><Eye size={18}/></button></div></Campo>
        {error&&<div className="aviso error" role="alert"><AlertCircle size={17}/>{error}</div>}
        <Boton type="submit" disabled={cargando} style={{width:'100%',justifyContent:'center',marginTop:8}}>{cargando?'Ingresando...':'Ingresar al sistema'} <ArrowRight size={18}/></Boton>
      </form>
    </div></section>
  </main>;
}


const roles={administrador:'Administrador',bibliotecario:'Bibliotecario',estudiante:'Estudiante'};
function App(){
 const [u,setU]=useState(null),[cargando,setCargando]=useState(true),[error,setError]=useState('');
 useEffect(()=>{api('/me').then(r=>{csrf=r.csrf;setU(r.usuario)}).catch(()=>{}).finally(()=>setCargando(false))},[]);
 async function salir(){setError('');try{await api('/logout','POST');csrf='';setU(null)}catch(e){setError(e.message)}}
 if(cargando)return <main className="panel-login"><p>Cargando...</p></main>;
 if(!u)return <Login alEntrar={setU}/>;
 return <main className="panel-login"><header><div className="marca-panel"><BookOpen/> <b>Biblioteca UPAO</b></div><Boton secundario onClick={salir}><LogOut size={18}/> Cerrar sesión</Boton></header><section className="panel-bienvenida"><span className="rol-panel">{roles[u.rol]}</span><h1>Panel de {roles[u.rol].toLowerCase()}</h1><p>Bienvenido, {nombreCompleto(u)}.</p><p>ID de usuario: {u.codigo}</p>{error&&<p role="alert">{error}</p>}</section>{u.rol!=='estudiante'&&<><Padron api={api} rol={u.rol}/><Libros api={api} rol={u.rol}/></>}{u.rol==='estudiante'&&<Busqueda api={api}/>}</main>;
}
createRoot(document.getElementById('root')).render(<App/>);
