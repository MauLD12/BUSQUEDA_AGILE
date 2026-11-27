# Biblioteca UPAO · Entrega 01 — Inicio de sesión

Primer incremento funcional reconstruido a partir del proyecto completo Biblioteca UPAO ID 9 Dígitos. Solo contiene HU-01: ingreso con ID, identificación del rol, sesión y salida. No incluye el código de catálogo, importación, préstamos ni reportes de etapas futuras. Se mantienen React, Express y SQLite para continuar el mismo proyecto.

## Requisitos

Windows o Linux, Node.js 24.15.0 o superior de la rama 24, npm y Visual Studio Code. Para las pruebas web en Windows, Microsoft Edge instalado; para Linux, Chromium de Playwright.

## Ejecutar en Windows (PowerShell)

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
npm.cmd install --prefix navegador --no-audit --no-fund
$env:BROWSER_VISIBLE = '1'
npm.cmd run test:e2e
npm.cmd run test:smoke
```

Los reportes TXT, XML y HTML se crean en `evidencias/`. `unitarias` contiene 11 pruebas aisladas; `pruebas` incluye esas 11 y 6 HTTP; `navegador` contiene 4 pruebas reales de navegador, incluidas las dos CP de interfaz. El total único esperado es 21, no 32. Las pruebas trabajan con bases temporales. En Windows se usa Edge; si no está disponible, instala Chromium con `node navegador/node_modules/playwright-core/cli.js install chromium` y usa `BROWSER_PATH` con la ruta al ejecutable o `BROWSER_CHANNEL=chrome` si Chrome está disponible. En Linux ejecuta `node navegador/node_modules/playwright-core/cli.js install --with-deps chromium` si tienes permisos.

Para validar todo de una vez, con dependencias de ambos proyectos y navegador disponibles: `npm.cmd run release:verify`. Una falla detiene la cadena. La evidencia que se incluye de preparación corresponde solo a las 11 pruebas aisladas. No demuestra aprobación HTTP, navegador, compilación o CI/CD.

## Documentación y DevOps

- `docs/HU-01.md`: historia, criterios, caso de uso y tabla de pruebas.
- `server/auth.js`: lógica de autenticación reutilizable en siguientes historias.
- `src/main.jsx`: interfaz del login y panel de bienvenida.
- `.github/workflows/ci-cd.yml`: integración continua, pruebas, compilación, entrega del artefacto y arranque temporal por un segundo job. No es alojamiento público permanente.
- `docs/DEVOPS.md`: instrucciones para conservar historial y continuar con el siguiente incremento.
- `docs/evidencia_inicial/`: resultados aislados realmente ejecutados durante la preparación.

La tabla `carreras` se conserva únicamente como soporte mínimo de las cuentas iniciales y su relación con los datos académicos futuros. No hay gestión de carreras ni de estudiantes en esta entrega.
