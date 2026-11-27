# Evidencias de preparación HU-04
- `pruebas.*`: 49 pruebas de servidor realmente ejecutadas (29 aisladas, 20 HTTP). Node 22.16.0, no Node 24 del CI.
- `unitarias.*`: subconjunto de 29, no sumar dos veces.
- `interfaz_dom_api.txt`: verificación complementaria JSDOM + React + API real de libros y búsqueda.
- `smoke_bundle_alternativo.txt`: smoke de un bundle alternativo de TypeScript para diagnóstico; no equivale a una compilación oficial Vite.
- `compilacion_bloqueada.txt`: Vite no encuentra dependencia nativa de Rollup para Linux en entorno de preparación. Las dependencias JavaScript disponibles provienen de una instalación Windows; no se distribuyen en el ZIP.
- Playwright real y Vite oficial pendientes en el equipo del usuario y GitHub Actions. No se altera ni se elimina una prueba para hacerla pasar.
