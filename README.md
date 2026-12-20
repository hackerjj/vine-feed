# Vine Feed
Página estática para ver desde el celular lo que detecta Vine Pro, con el mismo frontend que la consola, aunque la Mac esté lejos o apagada. Se publica en GitHub Pages.
## Cómo usarla
1. Abre tu link personal `https://.../vine-feed/#u=<URL /exec>&k=<clave de lectura>`. Configura sola y no pide nada.
2. Sin link: pega la URL `/exec` y la clave de lectura en Ajustes (engrane) y pulsa Guardar. Se guardan en localStorage (`vine_feed_cfg`).
3. Se actualiza cada 45 s. El botón Actualizar lo fuerza. Olvidar borra la configuración.
## Qué muestra
- Productos: todos con foto (en tandas de 60 y botón "Mostrar más"), tira del radar, contadores, buscador, filtros y orden. Por defecto Todos y Nuevos primero.
- Pedir abre la búsqueda en Vine. Ver abre el producto. Guardar e Ignorar se guardan en `vine_feed_fav` y `vine_feed_ign`.
- Se nos fueron: ventana 12 h, 24 h o 4 días (el feed lleva 96 h y hasta 500), con resumen y duración típica.
## Formato del feed y límites
- v2 (Vine Pro 4.11.0): ver `feed-contract.example.json`. Arreglos compactos con `cols`, diccionarios `q` y `rs`. Fotos como id (se arma `https://m.media-amazon.com/images/I/<id>._SS210_.jpg`).
- v1 viejo: `feed-contract.v1.example.json`. La página lo sigue leyendo.
- Tope del servidor: 220,000 bytes de feed, en trozos de 8,000 bytes (500 KB por almacén de Apps Script). La página manda `since=<hash>` y el servidor responde `unchanged` (unos 165 bytes) si nada cambió.
## Seguridad
La página es pública y no lleva secretos. La URL y la clave de lectura sólo viven en el celular. El token de escritura nunca entra a este repositorio.
## Cómo probar
`node tests/e2e.mjs` (usa Playwright de `Vine/aws/node_modules` y el `Code-feed.gs` real con simuladores). Imprime PASS por prueba y un bloque MEDIDAS. Las capturas van a `tests/screenshots` (ignorada por git).
