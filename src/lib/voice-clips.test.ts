import { describe, expect, it } from "vitest";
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

  it("deja pasar al TTS del sistema lo que no está grabado", () => {
    expect(resolveVoiceClips("Velocidad ajustada")).toEqual([]);
    expect(resolveVoiceClips("Quedan 7 segundos")).toEqual([]);
  });
});
