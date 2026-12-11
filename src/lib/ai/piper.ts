import "server-only";
import path from "node:path";
import { createRequire } from "node:module";

/**
 * Voix gratuite et illimitée, générée sur notre serveur : « Siwis », voix de femme française enregistrée en studio
 * (modèle Piper fr_FR-siwis-medium, données SIWIS sous licence CC BY 4.0 — voir voices/fr_FR-siwis-medium/MODEL_CARD ;
 * moteur sherpa-onnx). Choisie à la place de l'ancien modèle « UPMC » : pauses réellement silencieuses
 * (≈ −90 dB contre −53 dB) et prononciation bien plus nette.
 * Aucun quota externe : seule la limite de l'offre de l'étudiant s'applique.
 */
export const PIPER_VOICES = {
  siwis: { model: "fr_FR-siwis-medium", sid: 0, speed: 1, noiseScale: 0.5, noiseScaleW: 0.333 },
} as const;
export type PiperVoice = keyof typeof PIPER_VOICES;
export const piperVoice = (): PiperVoice => {
  const v = process.env.PIPER_VOICE as PiperVoice | undefined;
  return v && v in PIPER_VOICES ? v : "siwis";
};

type Tts = { generate(o: { text: string; sid: number; speed: number }): { samples: Float32Array; sampleRate: number } };
const engines = new Map<string, Tts>();
const dir = () => path.join(process.cwd(), "voices");

function engine(voice: (typeof PIPER_VOICES)[PiperVoice]): Tts {
  const { model } = voice;
  let e = engines.get(model);
  if (!e) {
    // chargement à l'exécution seulement (module natif)
    const sherpa = createRequire(import.meta.url)("sherpa-onnx-node");
    e = new sherpa.OfflineTts({
      model: {
        vits: { model: path.join(dir(), model, `${model}.onnx`), tokens: path.join(dir(), model, "tokens.txt"), dataDir: path.join(dir(), "espeak-ng-data"), noiseScale: voice.noiseScale, noiseScaleW: voice.noiseScaleW },
        numThreads: 2,
        provider: "cpu",
      },
      maxNumSentences: 1,
    }) as Tts;
    engines.set(model, e);
  }
  return e;
}

export const piperAvailable = (locale: string) => locale === "fr";

/** Texte → PCM 16 bits mono. */
export function synthesizePiper(text: string): { pcm: Int16Array; rate: number } {
  const v = PIPER_VOICES[piperVoice()];
  const { samples, sampleRate } = engine(v).generate({ text, sid: v.sid, speed: v.speed });
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767)));
  return { pcm, rate: sampleRate };
}

/** Charge le modèle sans rien générer (le premier « Écouter » n'attend pas le chargement). */
export function warmPiper() {
  engine(PIPER_VOICES[piperVoice()]);
}
