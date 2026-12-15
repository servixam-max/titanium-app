# Voz de entrenamiento

Las locuciones de los entrenamientos no usan el TTS del sistema. Se generan en
local con **Phonon** (`phonon:40m-es`, voz **Alba**), el mismo modelo que usa
Hermes para hablar, y se sirven como MP3 desde `public/audio/voice/`.

## Por qué

- La voz del TTS de Android cambia según el móvil y suena metálica.
- Phonon es local (Ollama), no depende de red ni de voces instaladas.
- La app decide entre locución pregrabada y TTS del sistema frase a frase: si
  no hay clip, sigue funcionando como antes.

## Generar o regenerar

Requisitos: Ollama con `phonon:40m-es` y `ffmpeg`.

```bash
ollama pull phonon:40m-es
npm run voice:generate
```

El script `scripts/generate-voice-clips.py`:

1. Sintetiza las frases fijas, los descansos y segundos restantes **de 1 a 120**
   (así cualquier temporizador usa la misma voz) y **un clip por ejercicio** del
   catálogo (`src/lib/data.ts`).
2. Normaliza el volumen a −16 LUFS y exporta MP3 mono 24 kHz a 64 kbps.
3. Escribe `src/lib/voice-clips.json` con el mapa texto normalizado → archivo.
4. Es reanudable: no vuelve a sintetizar lo que ya existe. Para forzar una
   frase, borra su MP3 y vuelve a ejecutar.

Coste actual: ~200 clips, 3,8 MB. El APK sube en esa medida.

## Cómo resuelve la app

`src/lib/audio.ts` normaliza el texto (minúsculas, sin acentos ni puntuación) y
prueba, en orden:

1. Frase exacta (`cues`).
2. Nombre de ejercicio suelto (`exercises`).
3. Patrones con nombre: `A por X`, `Prepárate para X`, `Siguiente ejercicio: X`,
   `Diez segundos. Prepárate para X`.
4. Descansos y segundos restantes.
5. Frases del calentamiento: preparación, primer ejercicio, descanso entre
   ejercicios y cierre.
6. Frases compuestas separadas por puntuación, si cada trozo tiene clip
   (`Prepárate, tres, dos, uno, a entrenar`).

Si nada coincide, se usa `NativeTTS` (Android) o Web Speech (navegador). Los
clips se reproducen con Web Audio y se cachean en memoria tras el primer uso.

## Añadir un ejercicio

Añade el ejercicio a `src/lib/data.ts` y ejecuta `npm run voice:generate`. El
nombre se convierte en slug (`Press de Banca Plano` →
`ex/press-de-banca-plano.mp3`); no hay que tocar el manifiesto a mano.

## Comprobar

- `npx vitest run src/lib/voice-clips.test.ts` cubre la resolución de frases.
- En la app: Ajustes → **Probar Voz**. Debe pedir los MP3
  (`preparate`, `tres`, `dos`, `uno`, `a_entrenar`) y no arrancar el TTS nativo.
