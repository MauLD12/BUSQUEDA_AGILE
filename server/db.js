import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// La base se guarda en la computadora, no se pierde al cerrar el navegador.
const archivo = resolve(process.env.DB_PATH || 'data/biblioteca.sqlite');
mkdirSync(dirname(archivo), { recursive: true });
export const db = new DatabaseSync(archivo);
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
export const uno = (sql, ...args) => db.prepare(sql).get(...args);
export const varios = (sql, ...args) => db.prepare(sql).all(...args);
export const ejecutar = (sql, ...args) => db.prepare(sql).run(...args);

// Una operación completa: si falla en medio, deshace todos los cambios.
export function transaccion(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = fn();
    db.exec('COMMIT');
    return resultado;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

