# Editor MIDI

Editor de MIDI ligero, sin dependencias: un solo piano roll en el navegador.

## Qué hace la versión 1

- **Piano roll** con teclado lateral (A0–C8), rejilla y números de compás.
- **Edición**: clic para crear una nota, arrastre para moverla, borde derecho para estirarla, clic derecho para borrarla, `Supr` borra la seleccionada, `Ctrl+Z` deshace.
- **Reproducción** con sonido propio del navegador (Web Audio): `Espacio` o el botón ▶.
- **Pulso (BPM)**, rejilla (1/1 … 1/16) y zoom ajustables.
- **Abrir `.mid`**: lee archivos MIDI estándar (formatos 0 y 1; SMPTE todavía no) y fusiona las notas de todas las pistas en el piano roll, conservando el canal de cada una como color.
- **Exportar `.mid`**: escribe un archivo MIDI estándar (formato 0) que cualquier programa (GarageBand, FL Studio, MuseScore, Ableton…) puede abrir.

## Cómo usarlo

No hay pasos de instalación ni compilación. Basta con abrir `index.html` en el navegador
(o servir la carpeta con cualquier servidor estático, por ejemplo `python3 -m http.server`).

## Estructura

| Archivo     | Qué es |
|-------------|--------|
| `index.html` | Página y controles |
| `style.css`  | Estilo: noche violeta-cian, tarjeta de vidrio |
| `app.js`     | Editor, interacción, reproducción |
| `midi.js`    | Lector/escritor de archivos MIDI (sin dependencias) |

## Próximos pasos posibles

- Varios canales/instrumentos editables por pista.
- Copiar y pegar, selección múltiple, cuantizar.
- Grabación desde teclado MIDI (Web MIDI API).
- Ajuste de velocidad (velocity) por nota.

Hecho a mano — la señal no duerme. 🎹
