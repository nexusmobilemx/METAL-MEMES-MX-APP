# MMMX News (versión web)

App para crear los posts, Reels y collages de **Metal Morfosis** y **Metal Memes MX**, ahora también en el navegador (iPhone, Android o computadora). Es la misma app que la versión de Android 2.4.

## Abrirla en el iPhone
1. Abre la página de GitHub Pages de este repositorio en Safari.
2. Toca Compartir y luego **Agregar a pantalla de inicio**. Queda como una app más, con el ícono de MMMX News.

## Qué cambia respecto a Android
- **Reels:** se graban en tiempo real (un Reel de 30 s tarda unos 30 s). Al terminar aparece un botón para compartirlo o guardarlo.
- **Buscar imágenes:** abre Google Imágenes en otra pestaña. Guarda la foto y elígela con *Mi galería*.
- **Guardar:** abre la hoja de compartir del teléfono; elige *Guardar imagen* o *Guardar video*.
- Noticias En vivo y fotos de las notas pasan por el servicio `mmmx-proxy` de Supabase (carpeta `supabase/functions`), porque el navegador no deja leer otros sitios directo. Solo responde a esta página (`https://nexusmobilemx.github.io`).

## Archivos
- `index.html`, `app.js`, `render.js`, `logos.js`, `style.css`, `fonts/`: la app (los mismos de Android).
- `web.js`, `web.css`, `manifest.webmanifest`, `icons/`: lo que la adapta al navegador.
- `anterior/`: la página que había antes en este repositorio ("Metal Memes MX - Creador de Contenido").

## Publicarla
En GitHub: Settings › Pages › Build and deployment › *Deploy from a branch* › rama `main`, carpeta `/ (root)`.
