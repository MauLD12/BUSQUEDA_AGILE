# Biblioteca UPAO · Entrega 04 — Inicio de sesión, padrón, libros y búsqueda

Cuarto incremento funcional sobre la versión corregida de LIBROS_AGILE. Contiene HU-01 a HU-04: login, padrón, gestión de libros y ejemplares y búsqueda estudiantil. No incluye solicitudes, préstamos ni reportes de demanda. El catálogo comienza vacío y el bibliotecario puede registrar libros. El administrador solo consulta el catálogo de gestión; el estudiante puede buscar por título, autor o código y filtrar por categoría, sin editar. Se mantienen React, Express y SQLite para continuar el mismo proyecto.

## Requisitos

Windows o Linux, Node.js 24.15.0 o superior de la rama 24, npm y Visual Studio Code. Para las pruebas web en Windows, Microsoft Edge instalado; para Linux, Chromium de Playwright.

## Ejecutar en Windows (CMD o PowerShell)

Abre esta carpeta (la que contiene package.json) en VS Code. Ejecuta:

```powershell
node -v
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Abre http://localhost:3000. Ctrl+C detiene el servidor. Si otra copia usa ese puerto, detenla primero. Usa una carpeta nueva y no copies la base de datos del proyecto final aquí.

## Cuentas locales de prueba

| Rol | ID | Contraseña inicial |
|---|---|---|
| Administrador | 000900001 | 12345678 |
| Bibliotecario | 000900002 | 12345678 |
| Estudiante | 000900003 | 12345678 |
| Estudiante | 000900004 | 12345678 |

Son cuentas de esta aplicación local, no credenciales oficiales de UPAO. Se usan correos reservados example.invalid en los datos iniciales; los datos no se deben utilizar en producción. No publicar un servicio con estas contraseñas iniciales ni subir padrones reales, claves o bases de datos a GitHub.

## Ejecutar pruebas y generar evidencias

Desde la raíz, después de instalar dependencias:

```powershell
npm.cmd run test:unit
npm.cmd run test:report
npm.cmd run build
npm.cmd ci --prefix navegador --no-audit --no-fund
$env:BROWSER_VISIBLE = '1'
npm.cmd run test:e2e
npm.cmd run test:smoke
```

Los reportes TXT, XML y HTML se crean en `evidencias/`. `unitarias` contiene 29 pruebas aisladas; `pruebas` incluye esas 29 y 20 HTTP; `navegador` contiene 10 pruebas de navegador. El total único esperado es 59. Las pruebas trabajan con bases temporales. En Windows se usa Edge; si no está disponible, instala Chromium con `node navegador/node_modules/playwright-core/cli.js install chromium` y usa `BROWSER_PATH` con la ruta al ejecutable o `BROWSER_CHANNEL=chrome` si Chrome está disponible. En Linux ejecuta `node navegador/node_modules/playwright-core/cli.js install --with-deps chromium` si tienes permisos.

Para validar todo de una vez, con dependencias de ambos proyectos y navegador disponibles: `npm.cmd run release:verify`. Una falla detiene la cadena. La evidencia anterior de HU-01 se conserva. La evidencia de HU-02 validada en CI se enlaza en docs/DEVOPS.md; HU-03 fue validada con 50/50 en GitHub Actions. En HU-04 se ejecutaron 49/49 de servidor; la compilación Vite y 10 pruebas de navegador requieren confirmación en Windows y CI. CI debe verificar todo el incremento.

## Documentación y DevOps

- `docs/HU-01.md`, `docs/HU-02.md`, `docs/HU-03.md`, `docs/HU-04.md`: historias, criterios, casos de uso y tablas de pruebas.
- `server/busqueda.js` y `src/busqueda.jsx`: búsqueda y disponibilidad de solo lectura.
- `docs/evidencia_hu04/`: evidencia real de preparación y límites del entorno.
- `server/libros.js` y `src/libros.jsx`: catálogo, ejemplares y ubicación.
- `docs/evidencia_hu03/`: resultados aislados realmente ejecutados.
- `server/auth.js`: lógica de autenticación reutilizable en siguientes historias.
- `src/main.jsx`: interfaz del login y panel de bienvenida.
- `.github/workflows/ci-cd.yml`: integración continua, pruebas, compilación, entrega del artefacto y arranque temporal por un segundo job. No es alojamiento público permanente.
- `docs/DEVOPS.md`: instrucciones para conservar historial y continuar con el siguiente incremento.
- `docs/evidencia_inicial/`: resultados aislados realmente ejecutados durante la preparación.

La tabla `carreras` se conserva únicamente como soporte mínimo de las cuentas iniciales y su relación con los datos académicos futuros. No hay gestión de carreras (HU-15). Sí hay padrón de estudiantes. Consulta docs/HU-02.md y ejemplos/padron_demostracion.xlsx. Los nuevos estudiantes no reciben una clave conocida; asignación de clave local en HU-09.
