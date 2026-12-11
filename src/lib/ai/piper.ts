import "server-only";
import path from "node:path";
import { createRequire } from "node:module";

/**
 * Voix d'homme gratuite et illimitée, générée sur notre serveur (modèle Piper « MLS » français, licence CC BY 4.0,
 * moteur sherpa-onnx). Aucun quota externe : seule la limite de l'offre de l'étudiant s'applique.
 * Environ 10 fois plus rapide que la lecture : la suite est prête avant la fin du passage en cours.
 */
export const PIPER_VOICES = {
  "mls-36": { model: "fr_FR-mls-medium", sid: 36, speed: 0.97 },
  "mls-80": { model: "fr_FR-mls-medium", sid: 80, speed: 1.4 },
  "mls-13": { model: "fr_FR-mls-medium", sid: 13, speed: 1.22 },
  "mls-6": { model: "fr_FR-mls-medium", sid: 6, speed: 1.5 },
  "mls-45": { model: "fr_FR-mls-medium", sid: 45, speed: 1.55 },
} as const;
export type PiperVoice = keyof typeof PIPER_VOICES;
export const piperVoice = (): PiperVoice => {
  const v = process.env.PIPER_VOICE as PiperVoice | undefined;
  return v && v in PIPER_VOICES ? v : "mls-36";
};

type Tts = { generate(o: { text: string; sid: number; speed: number }): { samples: Float32Array; sampleRate: number } };
const engines = new Map<string, Tts>();
const dir = () => path.join(process.cwd(), "voices");

function engine(model: string): Tts {
  let e = engines.get(model);
  if (!e) {
    // chargement à l'exécution seulement (module natif)
    const sherpa = createRequire(import.meta.url)("sherpa-onnx-node");
    e = new sherpa.OfflineTts({
      model: {
        vits: { model: path.join(dir(), model, `${model}.onnx`), tokens: path.join(dir(), model, "tokens.txt"), dataDir: path.join(dir(), "espeak-ng-data") },
        numThreads: 2,
        provider: "cpu",
      },
      maxNumSentences: 1,
    }) as Tts;
    engines.set(model, e);
  }
  return e;
}

export const piperAvailable = (locale: "fr" | "en") => locale === "fr";

/** Texte → PCM 16 bits mono. */
export function synthesizePiper(text: string): { pcm: Int16Array; rate: number } {
  const v = PIPER_VOICES[piperVoice()];
  const { samples, sampleRate } = engine(v.model).generate({ text, sid: v.sid, speed: v.speed });
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767)));
  return { pcm, rate: sampleRate };
}

/** Charge le modèle sans rien générer (le premier « Écouter » n'attend pas le chargement). */
export function warmPiper() {
  engine(PIPER_VOICES[piperVoice()].model);
}
