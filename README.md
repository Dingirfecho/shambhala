# Shambhala

Mapa isométrico en pixel art del reino de Shambhala y de su capital, Kalapa, con el estilo de los juegos de táctica de 32 bits. Por ahora es una página web.

## Verlo

No hay que compilar nada, pero la página usa módulos y necesita un servidor:

```
python3 -m http.server 8000
```

Después, abrir `http://localhost:8000/apps/web/`. Con `#kalapa` al final se entra directo a la capital.

## Qué hay en cada archivo

Todo está en `apps/web/`:

- `js/maps.js`: los dos mapas, casilla por casilla, y los lugares marcados.
- `js/world.js`: convierte los mapas en geometría 3D y resuelve qué se tocó.
- `js/textures.js` y `js/sprites.js`: texturas, personajes, barcas y nubes. Se dibujan por código, no hay imágenes.
- `js/main.js`: cámara, luz de día y de noche, controles y ventanas.
- `js/i18n/`: los textos en inglés, español, portugués, francés, griego e hindi.
- `js/kings.js`: los treinta y dos reyes.
- `vendor/three.min.js`: three.js, solo las partes que se usan (licencia MIT).
- `fonts/`: Pixelify Sans, Handjet, Alegreya y Tiro Devanagari Hindi (licencia OFL).

Después de tocar un texto, `node scripts/check-i18n.mjs` avisa si falta algo en algún idioma.

## Fuentes

Las fuentes de la descripción tradicional, y qué partes son interpretación artística, están en la ventana "Acerca de" del mapa.
