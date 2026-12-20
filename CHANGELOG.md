# Historial de versiones
## v1.2.0 — 20 dic 2026 · 03:22
### Agregado
- Logo nuevo (hoja de Vine sobre un radar) en el encabezado.
- Favicon (SVG e ICO), ícono de pantalla de inicio para iPhone y `manifest.webmanifest` para instalarla como app.
### Cambiado
- Diseño renovado: fondo con brillo verde, encabezado fijo con desenfoque, tarjetas de vidrio, pestañas tipo interruptor, contadores con color y botón Pedir con degradado.
- Fotos de producto sobre fondo blanco.
### Corregido
- Sin correcciones.
## v1.1.0 — 20 dic 2026 · 03:01
### Agregado
- Mismo frontend que la consola de Vine Pro: todos los productos con foto, tira del radar (8), contadores (total, nuevos, radar, favoritos, mayor precio) y "Mostrando X de Y".
- Buscador, filtros (Todos, Sólo nuevos, Radar 55+, Favoritos, $500+, $1,000+, $2,000+) y orden (Nuevos primero, Radar, Precio, Calificación).
- Tarjetas con etiquetas NUEVO, RADAR y TOP, motivos del radar, calificación y botones Pedir, Ver, Guardar e Ignorar. Chip "Ignorados (N)" para restaurar. Favoritos e ignorados quedan en el celular.
- Vista "Se nos fueron" con ventana de 12 h, 24 h o 4 días, modo, orden, casilla "Sólo $1,500+" y resumen con duración típica.
- Lee el feed v2 y el v1 viejo. Manda since=<hash> y trata unchanged e inconsistent sin borrar lo pintado.
- Pruebas Playwright con el Code-feed.gs real y 900 productos, con medición de bytes.
### Cambiado
- Lista en tandas de 60 (IntersectionObserver y botón "Mostrar más"). Sólo se repinta si cambia el hash.
- "Detectado hace" usa el reloj del servidor. Ejemplos de contrato: v1 renombrado y v2 nuevo.
- Se quitó el ancho máximo de 640 px para escritorio (2 o más columnas).
### Corregido
- Una foto rota ya no deja un hueco: se muestra un bloque "Sin foto".

## v1.0.1 — 20 dic 2026 · 01:42
### Agregado
- Link personal con la URL y la clave de lectura dentro del # (`#u=...&k=...`): abre el feed sin escribir nada y en cualquier dispositivo. La parte del # no se manda a ningún servidor.
### Cambiado
- El botón Olvidar también limpia el # de la barra.
### Corregido
- Sin correcciones.

## v1.0.0 — 19 dic 2026 · 19:03

### Agregado
- Página móvil del feed de Vine Pro: lista de productos detectados con botón Pedir.
- Panel de ajustes para guardar la URL del feed y la clave de lectura en el celular.
- Sección "Se nos fueron" con los productos que desaparecieron.
- Indicador de frescura que avisa si el monitor puede estar detenido.
- Control de versiones con modal "Historial de versiones".

### Cambiado
- Sin cambios.

### Corregido
- Sin correcciones.
