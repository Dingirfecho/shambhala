# Shambhala

Un mundo isométrico para aprender a soñar con Shambhala. Se crea un personaje, que queda guardado en el navegador. Tara Verde lo recibe en un paso entre montañas nevadas y lo guía hasta Kalapa. Después se camina por el reino y por su capital, Kalapa, se habla con su gente y se hace una práctica guiada de sueño. Es una página web, y las apps de iPhone y Android llevan esa misma página adentro.

## Verlo

No hay que compilar nada, pero la página usa módulos y necesita un servidor:

```
python3 -m http.server 8000
```

Después, abrir `http://localhost:8000/apps/web/`. Con `#kalapa` al final se entra directo a la capital.

## Qué hay en cada archivo

Todo está en `apps/web/`:

- `js/maps.js`: los tres mapas (el paso, el reino y Kalapa), casilla por casilla, y los puntos de interacción.
- `js/world.js`: convierte los mapas en geometría 3D y resuelve qué se tocó.
- `js/textures.js`: texturas y nubes. Se dibujan por código, no hay imágenes.
- `js/people.js` y `js/studio.js`: personas y animales, retratos y vista previa del personaje.
- `js/beings.js`: los 27 seres, en versión femenina, masculina y no binaria, y las partes de cada uno.
- `js/wardrobe.js`: la ropa, el calzado y lo que se lleva en el cuello y la espalda.
- `js/clay.js`: arma cada figura con formas simples.
- `js/guide.js`: la guía que va contando cómo imaginar Shambhala al caminar y girar.
- `js/arrival.js`: la llegada con Tara Verde: dónde se detiene, qué dice y cómo acompaña.
- `js/walk.js`: busca el camino entre casillas.
- `js/practice.js`: la práctica guiada, sus etapas y sus tiempos.
- `js/audio.js`: la música y los sonidos, sintetizados con muestras de 4 bits.
- `js/windows.js`: personaje, práctica, lugares, cuaderno de sueños y demás ventanas.
- `js/main.js`: cámara, luz, caminata y controles.
- `js/i18n/`: los textos en inglés, español, portugués, francés, griego e hindi. Las conversaciones están en `talk` y `asks`, la guía en `guide` y lo que dice Tara en `arrival`.
- `js/kings.js`: los treinta y dos reyes.
- `vendor/three.min.js`: three.js, solo las partes que se usan (licencia MIT).
- `fonts/`: Alegreya y Tiro Devanagari Hindi (licencia OFL).

Después de tocar un texto, `node scripts/check-i18n.mjs` avisa si falta algo en algún idioma.

## Las apps

- `apps/app`: arma la app con Capacitor. `build-www.mjs` copia la web, `native.js` le da voz, pantalla encendida y guardado en el teléfono, y `make-assets.cjs` dibuja el ícono y la pantalla de inicio.
- `apps/ios` y `apps/android`: los proyectos de cada tienda.
- `store/`: textos, capturas e imágenes de las fichas.
- [PUBLICAR.md](PUBLICAR.md): los pasos para publicar.

## Fuentes

Las fuentes de la descripción tradicional, y qué partes son interpretación artística, están en la ventana "Acerca de" del mapa.
