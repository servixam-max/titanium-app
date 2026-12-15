#!/usr/bin/env python3
"""Genera las locuciones de entrenamiento con Phonon (Ollama), en local.

- Voz Alba (es-ES), la misma que usa Hermes; 24 kHz mono, MP3 64 kbps.
- Normaliza el volumen (-16 LUFS) para que ninguna frase sople distinto.
- Es reanudable: si el MP3 ya existe, no vuelve a sintetizarlo.
- Escribe el manifiesto que consume la app en src/lib/voice-clips.json.

Uso: python3 scripts/generate-voice-clips.py
"""
from __future__ import annotations

import concurrent.futures
import json
import pathlib
import re
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "audio" / "voice"
EX = OUT / "ex"
MANIFEST = ROOT / "src" / "lib" / "voice-clips.json"
API = "http://localhost:11434/v1/audio/speech"
MODEL = "phonon:40m-es"
VOICE = "Alba"

# Frases fijas: clave de archivo -> texto que se dice.
FIXED = {
    "a_entrenar": "¡A entrenar!",
    "calentamiento_completado": "Calentamiento completado",
    "circuito_uno": "Circuito uno",
    "circuito_dos": "Circuito dos",
    "circuito_tres": "Circuito tres",
    "descansa": "Descansa",
    "diez_segundos": "Diez segundos",
    "dos": "Dos",
    "ejercicio": "Ejercicio",
    "entrenamiento_completado": "Entrenamiento completado. ¡Gran esfuerzo!",
    "faltan_30": "Faltan treinta segundos",
    "preparate": "Prepárate",
    "quedan_dos": "Quedan dos",
    "quedan_segundos": "Quedan segundos",
    "serie_completada": "Serie completada",
    "siguiente_ejercicio": "Siguiente ejercicio",
    "tiempo": "Tiempo",
    "trabajo": "Trabajo",
    "tres": "Tres",
    "ultima_serie": "Última serie",
    "ultimo_circuito": "Último circuito",
    "uno": "Uno",
    "vas_por_la_mitad": "Vas por la mitad",
    # Prefijos para encadenar con el nombre del ejercicio.
    "a_por": "A por",
    "preparate_para": "Prepárate para",
    # Frases de ánimo.
    "motivacion_1": "¡Buena serie! Tómate tu descanso.",
    "motivacion_2": "¡Serie lista! Respira hondo.",
    "motivacion_3": "¡Excelente trabajo! Recupérate.",
    "motivacion_4": "¡Bien hecho! Vamos a por la siguiente.",
    # Calentamiento (antes caía al TTS del sistema)
    "preparate_calentar": "Prepárate para calentar",
    "primer_ejercicio": "Primer ejercicio",
    "descanso": "Descanso",
    "respiro": "Tómate un respiro antes de empezar el entrenamiento",
    "dalo_todo": "¡Dalo todo!",
    "sigue_asi": "Sigue así",
    "velocidad": "Velocidad ajustada",
    "quedan_dos_series": "Quedan dos series",
    "quedan_2_series": "Quedan 2 series",
    "vas_por_la_mitad_entreno": "Vas por la mitad del entrenamiento",
    "de_dos": "de dos",
    "de_tres": "de tres",
    "de_cuatro": "de cuatro",
    "circuito_cuatro": "Circuito cuatro",
    "circuito_cinco": "Circuito cinco",
    "circuito_seis": "Circuito seis",
}

REST = list(range(1, 121))
REMAIN = list(range(1, 121))


def normalize(text: str) -> str:
    text = text.strip().lower()
    text = "".join(
        c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn"
    )
    text = re.sub(r"[^a-z0-9ñ]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def slug(text: str) -> str:
    return normalize(text).replace(" ", "-")


def synth(texto: str, destino: pathlib.Path) -> None:
    if destino.exists() and destino.stat().st_size > 800:
        return
    body = json.dumps(
        {"model": MODEL, "input": texto, "voice": VOICE, "response_format": "wav"}
    ).encode()
    req = urllib.request.Request(API, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as resp:
        wav = resp.read()
    if len(wav) < 1000:
        raise RuntimeError(f"respuesta vacía para {texto!r}")
    destino.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp.write(wav)
        tmp_path = tmp.name
    try:
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-i", tmp_path,
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ar", "24000", "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "64k",
                str(destino),
            ],
            check=True,
        )
    finally:
        pathlib.Path(tmp_path).unlink(missing_ok=True)


def load_exercise_names() -> list[str]:
    source = (ROOT / "src" / "lib" / "data.ts").read_text()
    names = re.findall(r'name:\s*"([^"]+)"', source)
    # Fuera nombres que no son ejercicios (planes, categorías, etc. tienen otros campos).
    seen, out = set(), []
    for n in names:
        if n in seen:
            continue
        seen.add(n)
        out.append(n.strip())
    return out


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    jobs: list[tuple[str, pathlib.Path]] = []

    for key, texto in FIXED.items():
        jobs.append((texto, OUT / f"{key}.mp3"))
    for secs in REST:
        jobs.append((f"Descansa {secs} segundos", OUT / f"descansa_{secs}.mp3"))
    for secs in REMAIN:
        jobs.append((f"Quedan {secs} segundos", OUT / f"quedan_{secs}.mp3"))

    names = load_exercise_names()
    for name in names:
        jobs.append((name, EX / f"{slug(name)}.mp3"))

    print(f"{len(jobs)} locuciones ({len(names)} ejercicios)", flush=True)
    fallos = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futuros = {
            pool.submit(synth, texto, destino): (texto, destino)
            for texto, destino in jobs
        }
        for i, fut in enumerate(concurrent.futures.as_completed(futuros), 1):
            texto, destino = futuros[fut]
            try:
                fut.result()
            except Exception as exc:  # noqa: BLE001
                fallos += 1
                print(f"FALLO {texto!r}: {exc}", flush=True)
            if i % 25 == 0 or i == len(futuros):
                print(f"  {i}/{len(futuros)}", flush=True)

    manifest = {
        "voice": VOICE,
        "model": MODEL,
        "cues": {normalize(t): f"/audio/voice/{p.name}" for t, p in jobs[: len(FIXED)]},
        "rest": {str(s): f"/audio/voice/descansa_{s}.mp3" for s in REST},
        "remaining": {str(s): f"/audio/voice/quedan_{s}.mp3" for s in REMAIN},
        "prefixes": {
            "a_por": "/audio/voice/a_por.mp3",
            "preparate_para": "/audio/voice/preparate_para.mp3",
            "siguiente_ejercicio": "/audio/voice/siguiente_ejercicio.mp3",
            "diez_segundos": "/audio/voice/diez_segundos.mp3",
        },
        "exercises": {normalize(n): f"/audio/voice/ex/{slug(n)}.mp3" for n in names},
    }
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n")
    print(f"manifiesto: {MANIFEST} ({len(manifest['exercises'])} ejercicios)")
    return 1 if fallos else 0


if __name__ == "__main__":
    sys.exit(main())
