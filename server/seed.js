import { uno, ejecutar } from './db.js';
import { cifrar } from './util.js';

export function datosIniciales() {
  if (uno('SELECT id FROM usuarios LIMIT 1')) return;
  const carreras = [
    ['Ingeniería de Sistemas e Inteligencia Artificial',10],
    ['Medicina Humana',14], ['Derecho',12], ['Enfermería',10], ['Arquitectura',10]
  ];
  for (const [nombre, ciclos] of carreras)
    ejecutar('INSERT INTO carreras(nombre,ciclos) VALUES(?,?)', nombre, ciclos);
  const personas = [
    ['000900001','Carlos','Rojas Salas','crojass901@example.invalid','administrador',null,null],
    ['000900002','Lucía','Torres Vega','ltorresv902@example.invalid','bibliotecario',null,null],
    ['000900003','Mateo','García Ramos','mgarciar903@example.invalid','estudiante',1,5],
    ['000900004','Valeria','Castro León','vcastrol904@example.invalid','estudiante',1,4],
  ];
  for (const [codigo,nombres,apellidos,mail,rol,carrera,ciclo] of personas)
    ejecutar('INSERT INTO usuarios(codigo,nombres,apellidos,correo,clave,rol,carrera_id,ciclo) VALUES(?,?,?,?,?,?,?,?)',
      codigo,nombres,apellidos,mail,cifrar('12345678'),rol,carrera,ciclo);
}
