# Sanavera Retro — código fuente

Aplicación web para jugar el catálogo de Internet Archive (NES, Master System, Mega Drive, SNES, arcade y PlayStation).

Hay dos formas de ejecutarla:

- **Vista de desarrollo** (React + TanStack Start): `npm install` y `npm run dev`. Pensada para seguir editando la interfaz del estante.
- **Sitio estático**, el que se publica: `npm run build:pages`. Genera la carpeta `pages-dist/` con `index.html` en la raíz. Esa carpeta se sube a GitHub Pages. No usa servidor propio.

## Dónde está cada cosa

- `src/routes/index.tsx` — entrada de desarrollo. Comparte la sala de `src/components/retro-shelf.tsx` con GitHub Pages.
- `src/lib/cabinet.ts` — búsqueda en Internet Archive y elección del archivo jugable. Lo usan las dos versiones.
- `public/player.html` y `public/player/` — pantalla de juego, carga de discos y controles táctiles. También se copia al sitio estático.
- `pages-src/` — entrada estática de la misma sala.
- `vite.pages.config.ts` — compilación con rutas relativas, para que funcione dentro de un subdirectorio de GitHub Pages.

Los favoritos se guardan en el navegador, clave `vitrina.favs`. No los renombres si querés conservar los que ya existen.

## Controles

El joystick virtual manda las direcciones del pad (arriba, abajo, izquierda, derecha, diagonales).

- NES: desde B, deslizá hacia A para sumar el salto. Volvé a B para soltar A y repetirlo. Tocá A directamente para usarlo solo. En Mando podés activar los turbos y el combo fijo.
- Master System: 1, 2 y Pausa.
- Mega Drive: X Y Z / A B C, más Mode y Start. La asignación sigue el mapa RetroPad de Genesis Plus GX (el mismo que ya usaban A, B y C).
- SNES: X, Y, A, B, L, R, Select, Start.
- En PlayStation podés acercar R1 a la ✕. Desde R1, deslizá hacia ✕ para pulsar los dos. Volvé a R1 para soltar únicamente ✕ y repetir el disparo.
- Arcade: botones 1 a 6, Ficha y 1P. Se puede dejar visibles 2, 3, 4 o 6, y cambiar entre el mapa clásico (1=B, 2=A, 3=Y…) y el alterno (1=B, 2=Y, 3=A…). Se recuerda en `sanavera.arcade`.

El botón Pantalla completa incluye el mando. Abrir Mando pausa la partida. Los dedos, el teclado y los turbos liberan sus entradas al cambiar de vista.

En el menú ☰, elegí **Mover botones** y arrastrá cualquier botón o la cruceta. Volvé al menú y tocá **Guardar**. El navegador recuerda las posiciones por consola y por orientación. **Restablecer** recupera la distribución original de la orientación actual. **Descartar cambios** vuelve al último diseño guardado.

## Archivos de PlayStation

Abrí el selector del reproductor desde la sala. Para un disco CUE podés agregar la hoja y todas sus pistas juntas o en varias selecciones. También podés abrir un solo CHD, PBP, ISO o un ZIP preparado para el núcleo. La BIOS de tu consola es opcional. El navegador conserva los archivos en el dispositivo.

## Dependencias externas

Los juegos no están incluidos. El navegador los pide a Internet Archive (`archive.org` y `cors.archive.org`). El emulador se carga desde `https://cdn.emulatorjs.org/4.2.3/data/`. Esas dos direcciones tienen que estar disponibles; no hace falta un backend propio.
