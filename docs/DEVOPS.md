# DevOps — Entrega 01 y transferencia al siguiente integrante

Modelo acordado: repositorios acumulativos, uno por incremento, de modo que el primero solo muestre HU-01. Se reconstruye el avance a partir del proyecto completo, sin inventar autorías, fechas ni trabajo pasado. Los integrantes harán sus propios cambios y commits reales.

## Primer integrante

1. Ejecutar `npm.cmd run release:verify` después de instalar dependencias y preparar el navegador. Revisar reportes. No declarar aprobado si falla algún caso.
2. Crear en GitHub un repositorio privado vacío llamado `Biblioteca-UPAO-01`, sin README ni licencia autogenerados. Conceder acceso al compañero y al docente si corresponde.
3. Desde la carpeta de esta entrega, comprobar `git status`. Solo si aún no es un repositorio, ejecutar `git init -b main`. Revisar `git status --short` y `.gitignore` (no subir datos, contraseñas reales, dependencias ni bases de datos).
4. Ejecutar `git add .`, revisar `git diff --cached --stat` y `git diff --cached --name-only`, luego `git commit -m "feat: reconstruir HU-01 inicio de sesion y pruebas"`. Configurar Git con la identidad propia si lo solicita.
5. Conectar `git remote add origin URL_REAL_DEL_REPO_01` (reemplazar por la URL de GitHub) y `git push -u origin main`.
6. Revisar Actions: integración, pruebas, compilación, navegador y operación de prueba. Descargar los artefactos y guardar evidencia real. No se ha realizado este push ni se ha comprobado Actions en la preparación.

## Segundo integrante

Crear `Biblioteca-UPAO-02` vacío y privado. Clonar el primer repositorio y conservar su historial:

```powershell
git clone URL_REAL_DEL_REPO_01 Biblioteca-UPAO-02
cd Biblioteca-UPAO-02
git remote rename origin anterior
git remote add origin URL_REAL_DEL_REPO_02
```

No ejecutar los siguientes pasos hasta desarrollar realmente HU-02: agregar importación y consulta del padrón por administrador y bibliotecario, impedir registro/edición manual, y conservar desactivación/reactivación solo para administrador. Añadir pruebas y documentación, sin eliminar las comprobaciones anteriores. La prueba de ausencia de módulos debe evolucionar conforme se habiliten sus funcionalidades; no borrar pruebas de regresión de autenticación. Al integrar futuras historias, ampliar CA3 para proteger sus datos y rutas.

Después de verificar el código nuevo y anterior, realizar commit con identidad propia y subir `git push -u origin main`. El repositorio 01 queda intacto. Repetir en el siguiente incremento y guardar evidencias de cada versión. Para volver a la versión anterior, se puede clonar su repositorio o ejecutar la versión correspondiente del historial, sin destruir cambios.

El despliegue temporal de Actions valida el arranque de la aplicación. Si el docente exige una URL permanente, configurar un entorno de pruebas autorizado y seguro por separado. No usar las cuentas iniciales en Internet.
