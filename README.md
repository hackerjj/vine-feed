# Vine Feed

Página estática para ver desde el celular lo que detecta Vine Pro, aunque la Mac esté lejos o apagada. Se publica en GitHub Pages.

## Cómo usarla

1. Abre la URL de la página en el celular.
2. La primera vez aparece el panel de ajustes. Pega la URL `/exec` del Apps Script del feed y la clave de lectura.
3. Pulsa Guardar. Los datos quedan en el almacenamiento local del navegador del celular (localStorage, clave `vine_feed_cfg`). Es una sola vez.
4. La página se actualiza sola cada 45 segundos. También hay un botón Actualizar.

El engrane abre de nuevo los ajustes. El botón Olvidar borra la configuración guardada.

## Seguridad

La página es pública, por eso no lleva ningún secreto en el código. La URL y la clave de lectura solo viven en el celular de Jair. El token de escritura nunca entra a este repositorio.

## Botón Pedir

Solo abre la búsqueda del producto en Vine, con el enlace que ya viene armado en el feed. Los clics para pedir los da Jair.

## Contrato

Ver `feed-contract.example.json` para la forma de los datos.
