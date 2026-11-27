import { uno, ejecutar } from './db.js';
import { error, exigir, verificar, hashToken, tokenNuevo, fechaHora, idUsuarioValido } from './util.js';
const usuarioPublico = u => ({id:u.id, codigo:u.codigo,nombres:u.nombres,apellidos:u.apellidos,correo:u.correo,
  rol:u.rol,activo:!!u.activo,carrera_id:u.carrera_id,ciclo:u.ciclo});

export function crearAuth() {
  // Funciona con cookies HTTP Only (no guardamos la sesión en localStorage).
  const cookie = (token, segundos) => `biblio_sesion=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${segundos}`;
  const intentos = new Map();
  function iniciar(req, res) {
    const ip = req.ip || 'local';
    const actual = intentos.get(ip) || { cuenta:0, hasta:Date.now()+600000 };
    if (actual.hasta < Date.now()) { actual.cuenta=0; actual.hasta=Date.now()+600000; }
    exigir(actual.cuenta < 12, 'Muchos intentos. Intenta nuevamente en unos minutos.', 429);
    const entrada = req.body?.usuario ?? '';
    const clave = req.body?.clave;
    exigir(entrada !== '', 'Escribe tu ID de usuario.');
    const u = idUsuarioValido(entrada) ? uno('SELECT * FROM usuarios WHERE codigo=?', entrada) : null;
    if (!u || !u.activo || !verificar(clave, u.clave)) {
      actual.cuenta++; intentos.set(ip,actual);
      error('ID o contraseña incorrectos.', 401);
    }
    intentos.delete(ip);
    const token = tokenNuevo();
    const vence = new Date(Date.now()+8*3600000).toISOString();
    ejecutar('DELETE FROM sesiones WHERE vence<?', fechaHora());
    ejecutar('INSERT INTO sesiones(token,usuario_id,vence) VALUES(?,?,?)', hashToken(token), u.id, vence);
    res.setHeader('Set-Cookie',cookie(token,8*3600));
    return { usuario: usuarioPublico(u), csrf: token.slice(0,24) };
  }

  function autenticar(req) {
    const raw = (req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith('biblio_sesion='));
    const token = raw?.slice('biblio_sesion='.length) || '';
    const sesion = token && uno('SELECT * FROM sesiones WHERE token=? AND vence>?', hashToken(token), fechaHora());
    exigir(sesion, 'Tu sesión terminó. Ingresa de nuevo.', 401);
    const u = uno('SELECT * FROM usuarios WHERE id=? AND activo=1', sesion.usuario_id);
    exigir(u, 'La cuenta no está activa.', 401);
    if (!['GET','HEAD'].includes(req.method))
      exigir(req.headers['x-csrf-token'] === token.slice(0,24), 'Recarga la página e inicia sesión de nuevo.', 403);
    return { u, sesion, token };
  }
  function comprobarRol(ses, roles) {
    if (roles) exigir(roles.includes(ses.u.rol), 'No tienes permiso para hacer eso.', 403);
  }
  function perfil({u,token}) {return {usuario:usuarioPublico(u),csrf:token.slice(0,24)};}
  function salir({sesion},res) {
    ejecutar('DELETE FROM sesiones WHERE token=?',sesion.token);
    res.setHeader('Set-Cookie',cookie('',0));
    return {ok:true};
  }
  return {iniciar,autenticar,comprobarRol,perfil,salir};
}
