import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export function error(mensaje, status = 400) {
  const e = new Error(mensaje); e.status = status; throw e;
}
export function exigir(condicion, mensaje, status = 400) {
  if (!condicion) error(mensaje, status);
}
export function claveValida(clave) {
  exigir(typeof clave === 'string' && /^[A-Za-z0-9]{8,10}$/.test(clave),
    'La contraseña debe tener de 8 a 10 caracteres, solo letras o números (sin espacios ni símbolos).');
  return clave;
}
export function cifrar(clave) {
  const sal = randomBytes(16).toString('hex');
  return sal + ':' + scryptSync(clave, sal, 64).toString('hex');
}
export function verificar(clave, hash) {
  if (typeof clave !== 'string' || typeof hash !== 'string' || !hash.includes(':')) return false;
  const [sal, esperado] = hash.split(':');
  try {
    const a = scryptSync(clave, sal, 64); const b = Buffer.from(esperado, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch { return false; }
}
export const hashToken = token => createHash('sha256').update(token).digest('hex');
export const tokenNuevo = () => randomBytes(32).toString('hex');
export const fechaHora = () => new Date().toISOString();

export function idUsuarioValido(valor) {
  return typeof valor === 'string' && /^000[0-9]{6}$/.test(valor);
}
export function idUsuario(valor) {
  exigir(idUsuarioValido(valor), 'El ID debe tener 9 dígitos y comenzar con 000.');
  return valor;
}
