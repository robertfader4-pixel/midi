# Editor MIDI

Editor de MIDI multipista en el navegador, sin dependencias ni instalación.

## Qué hace (v2)

- **Piano roll** con teclado lateral (A0–C8), rejilla y números de compás.
- **Pistas**: lista al estilo de un estudio — nombre, canal, instrumento General MIDI (los 128 sonidos), Mute/Solo, volumen, percusión en el canal 10. Botones «+ Pista» y «+ Percusión».
- **Edición**: clic crea una nota, arrastre la mueve, el borde derecho la estira, clic derecho la borra, `Supr` borra la seleccionada, `Ctrl+Z` deshace. La rueda del ratón sobre una nota cambia su **velocidad**.
- **Инструменты**: карандаш (клик — создать ноту, растягивать — тянуть), ластик (клик или протянуть по нотам — стереть), рука (переместить полотно). Рядом с полотном.
- **Sonido**: síntesis por capas (2–4 osciladores por instrumento, ADSR, filtro con envolvente, vibrato en cuerdas/leads), reverb por convolución y compresor en el master. La percusión tiene click en el bombo.
- **Reproducción**: `Espacio` o botón ▶, con loop opcional y seguimiento automático de la vista.
- **Cuantizar**: alinea la pista activa a la rejilla elegida.
- **Abrir `.mid`**: formatos 0 y 1; cada canal se convierte en una pista, conservando instrumentos y velocidades. SMPTE no soportado todavía.
- **Exportar `.mid`**: formato 1 (pista de tempo + una pista por canal), con program changes incluidos — abre en GarageBand, FL Studio, MuseScore, Ableton, etc.
- **Autoguardado**: el proyecto se guarda solo en el navegador (localStorage) y vuelve al abrir la página.

## Cómo usarlo

Abrí `index.html` en el navegador, o serví la carpeta con `python3 -m http.server`.

## Estructura

| Archivo     | Qué es |
|-------------|--------|
| `index.html` | Página y controles |
| `style.css`  | Estilo: noche violeta-cian, panel de vidrio |
| `app.js`     | Editor, pistas, síntesis, reproducción |
| `midi.js`    | Lector/escritor MIDI multitrack (sin dependencias) |
| `preludio.mid` | Ejemplo exportado por el propio editor |

## Próximos pasos posibles

- Vista de partitura, lista de eventos, letra y marcadores.
- Copiar/pegar, selección múltiple, grabación desde teclado MIDI (Web MIDI).
- Control de envío a los 128 controles (sustain, expresión).

Hecho a mano — la señal no duerme. 🎹
