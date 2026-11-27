CREATE TABLE IF NOT EXISTS carreras (
 id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL UNIQUE, ciclos INTEGER NOT NULL CHECK(ciclos BETWEEN 1 AND 20)
);
CREATE TABLE IF NOT EXISTS usuarios (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 codigo TEXT NOT NULL UNIQUE COLLATE NOCASE,
 nombres TEXT NOT NULL, apellidos TEXT NOT NULL,
 correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
 clave TEXT NOT NULL,
 rol TEXT NOT NULL CHECK(rol IN ('estudiante','bibliotecario','administrador')),
 carrera_id INTEGER REFERENCES carreras(id), ciclo INTEGER,
 activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1))
);
CREATE TABLE IF NOT EXISTS sesiones (
 token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
 vence TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS padron_lotes (
 id INTEGER PRIMARY KEY AUTOINCREMENT, periodo TEXT NOT NULL, hash TEXT NOT NULL, total INTEGER NOT NULL,
 creado_por INTEGER NOT NULL REFERENCES usuarios(id), fecha TEXT NOT NULL,
 UNIQUE(periodo,hash)
);
CREATE TABLE IF NOT EXISTS estudiantes_cambios (
 id INTEGER PRIMARY KEY AUTOINCREMENT, estudiante_id INTEGER NOT NULL REFERENCES usuarios(id),
 periodo TEXT, fuente TEXT NOT NULL CHECK(fuente IN ('padron','manual')),
 lote_id INTEGER REFERENCES padron_lotes(id),
 carrera_anterior INTEGER REFERENCES carreras(id), carrera_nueva INTEGER REFERENCES carreras(id),
 ciclo_anterior INTEGER, ciclo_nuevo INTEGER,
 datos_anteriores TEXT, datos_nuevos TEXT, motivo TEXT NOT NULL,
 modificado_por INTEGER NOT NULL REFERENCES usuarios(id), fecha TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS estudiante_cambios_alumno ON estudiantes_cambios(estudiante_id,id DESC);
