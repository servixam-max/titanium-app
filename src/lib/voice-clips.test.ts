import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "./voice-clips.json";
import { resolveVoiceClips } from "./audio";

/**
 * La voz de entrenamiento sale de MP3 pregrabados con Phonon. Si el resolver
 * falla, el usuario vuelve a oír el TTS metálico del sistema sin ningún error
 * visible: por eso estas frases se comprueban una a una.
 */
describe("Locuciones pregrabadas de entrenamiento", () => {
  it("resuelve las frases fijas", () => {
    expect(resolveVoiceClips("¡A entrenar!")).toEqual(["/audio/voice/a_entrenar.mp3"]);
    expect(resolveVoiceClips("Serie completada")).toEqual([
      "/audio/voice/serie_completada.mp3",
    ]);
    expect(resolveVoiceClips("Entrenamiento completado. ¡Gran esfuerzo!")).toEqual([
      "/audio/voice/entrenamiento_completado.mp3",
    ]);
  });

  it("encadena prefijo y nombre de ejercicio", () => {
    const clips = resolveVoiceClips("A por Press de Banca Plano");
    expect(clips[0]).toBe("/audio/voice/a_por.mp3");
    expect(clips[1]).toMatch(/^\/audio\/voice\/ex\/press-de-banca-plano\.mp3$/);
  });

  it("resuelve preparación y siguiente ejercicio", () => {
    expect(resolveVoiceClips("Prepárate para Sentadilla Goblet")[0]).toBe(
      "/audio/voice/preparate_para.mp3",
    );
    expect(resolveVoiceClips("Siguiente ejercicio: Press Militar Sentado")[0]).toBe(
      "/audio/voice/siguiente_ejercicio.mp3",
    );
    expect(
      resolveVoiceClips("Diez segundos. Prepárate para Press Militar Sentado"),
    ).toHaveLength(3);
  });

  it("resuelve descansos y segundos restantes", () => {
    expect(resolveVoiceClips("Descansa 30 segundos")).toEqual([
      "/audio/voice/descansa_30.mp3",
    ]);
    expect(resolveVoiceClips("Quedan 15 segundos")).toEqual([
      "/audio/voice/quedan_15.mp3",
    ]);
  });

  it("encadena frases compuestas ya grabadas", () => {
    expect(resolveVoiceClips("Prepárate, tres, dos, uno, a entrenar")).toEqual([
      "/audio/voice/preparate.mp3",
      "/audio/voice/tres.mp3",
      "/audio/voice/dos.mp3",
      "/audio/voice/uno.mp3",
      "/audio/voice/a_entrenar.mp3",
    ]);
  });

  it("usa la misma voz en el calentamiento", () => {
    expect(
      resolveVoiceClips("Prepárate para calentar. Primer ejercicio: Press de Banca Plano"),
    ).toEqual([
      "/audio/voice/preparate_calentar.mp3",
      "/audio/voice/primer_ejercicio.mp3",
      "/audio/voice/ex/press-de-banca-plano.mp3",
    ]);
    expect(
      resolveVoiceClips("Descanso. Siguiente ejercicio: Press de Banca Plano"),
    ).toEqual([
      "/audio/voice/descanso.mp3",
      "/audio/voice/siguiente_ejercicio.mp3",
      "/audio/voice/ex/press-de-banca-plano.mp3",
    ]);
    expect(
      resolveVoiceClips(
        "¡Calentamiento completado! Tómate un respiro antes de empezar el entrenamiento.",
      ),
    ).toEqual(["/audio/voice/calentamiento_completado.mp3", "/audio/voice/respiro.mp3"]);
  });

  it("deja pasar al TTS del sistema lo que no está grabado", () => {
    expect(resolveVoiceClips("Texto sin locución")).toEqual([]);
    expect(resolveVoiceClips("Quedan 300 segundos")).toEqual([]);
  });

  it("el manifiesto está completo y cada mp3 existe en disco", () => {
    const paths = new Set<string>();
    const walk = (value: unknown) => {
      if (typeof value === "string") {
        if (value.endsWith(".mp3")) paths.add(value);
        return;
      }
      if (value && typeof value === "object") {
        Object.values(value as Record<string, unknown>).forEach(walk);
      }
    };
    walk(manifest);

    const missing = [...paths].filter(
      (clip) => !existsSync(path.join(process.cwd(), "public", clip)),
    );

    expect(missing).toEqual([]);
    expect(paths.size).toBeGreaterThan(430);
    expect(Object.keys(manifest.rest)).toHaveLength(120);
    expect(Object.keys(manifest.remaining)).toHaveLength(120);
    expect(Object.keys(manifest.exercises).length).toBeGreaterThan(150);
  });
});
