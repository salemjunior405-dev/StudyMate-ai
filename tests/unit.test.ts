import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { quoteInCourse } from "@/lib/ai/grounding";
import { extractPdfText, isPdf } from "@/lib/pdf";
import { QuizStrict } from "@/lib/ai/schemas";
import { effectivePlan } from "@/lib/plans";

const fx = (f: string) => path.join(__dirname, "fixtures", f);
const course = fs.readFileSync(fx("cours.txt"), "utf8");

describe("ancrage des extraits dans le cours", () => {
  it("accepte un extrait exact, même avec casse/ponctuation/espaces différents", () => {
    expect(quoteInCourse("La chlorophylle est le pigment vert qui absorbe la lumière", course)).toBe(true);
    expect(quoteInCourse("la phase sombre,  ou CYCLE DE CALVIN, a lieu dans le stroma", course)).toBe(true);
  });
  it("accepte un extrait avec une légère coupure", () => {
    expect(quoteInCourse("Plusieurs facteurs limitent la photosynthèse : l'intensité lumineuse, la concentration en dioxyde de carbone et la température", course)).toBe(true);
  });
  it("rejette un extrait inventé ou reformulé", () => {
    expect(quoteInCourse("La photosynthèse a été découverte par Jan Ingenhousz en 1779", course)).toBe(false);
    expect(quoteInCourse("Les plantes utilisent le soleil pour fabriquer du sucre à partir de l'eau", course)).toBe(false);
    expect(quoteInCourse("", course)).toBe(false);
  });
});

describe("extraction PDF", () => {
  it("extrait le texte d'un PDF texte", async () => {
    const bytes = new Uint8Array(fs.readFileSync(fx("cours-texte.pdf")));
    expect(isPdf(bytes)).toBe(true);
    const r = await extractPdfText(bytes);
    expect(r.ok && !r.scanned).toBe(true);
    if (r.ok) expect(r.text).toContain("cycle de Calvin");
  });
  it("détecte un PDF scanné (sans couche texte) pour l'envoyer en OCR", async () => {
    const r = await extractPdfText(new Uint8Array(fs.readFileSync(fx("cours-scanne.pdf"))));
    expect(r.ok && r.scanned).toBe(true);
  });
  it("signale un fichier corrompu comme illisible", async () => {
    const junk = new TextEncoder().encode("%PDF-1.4 ceci n'est pas un vrai pdf");
    const r = await extractPdfText(junk);
    expect(r.ok).toBe(false);
  });
  it("refuse un fichier qui n'est pas un PDF", () => {
    expect(isPdf(new TextEncoder().encode("hello world"))).toBe(false);
  });
});

describe("validation du quiz", () => {
  const q = { question: "Q", options: ["a", "b", "c", "d"], correct_index: 1, explanation: "e", source_quote: "s" };
  it("exige exactement 10 questions à 4 options", () => {
    expect(QuizStrict.safeParse({ questions: Array(10).fill(q) }).success).toBe(true);
    expect(QuizStrict.safeParse({ questions: Array(9).fill(q) }).success).toBe(false);
    expect(QuizStrict.safeParse({ questions: Array(10).fill({ ...q, options: ["a", "b", "c"] }) }).success).toBe(false);
    expect(QuizStrict.safeParse({ questions: Array(10).fill({ ...q, correct_index: 4 }) }).success).toBe(false);
  });
});

describe("offres", () => {
  it("un Premium expiré redevient gratuit", () => {
    expect(effectivePlan("premium", null)).toBe("premium");
    expect(effectivePlan("premium", "2000-01-01T00:00:00Z")).toBe("free");
    expect(effectivePlan("admin", null)).toBe("free");
  });
});

describe("choix automatique du modèle Gemini", async () => {
  const { pickFlashModel, rankModels, withModels } = await import("@/lib/ai/gemini");
  const { ApiError } = await import("@google/genai");
  it("classe : flash stables récents, puis lite, jamais image/tts", () => {
    expect(rankModels(["models/gemini-2.5-flash", "models/gemini-3.8-flash", "models/gemini-3.8-flash-lite", "models/gemini-2.5-pro", "models/gemini-3-flash-image", "models/gemini-4-flash-preview"]))
      .toEqual(["gemini-3.8-flash", "gemini-2.5-flash", "gemini-3.8-flash-lite", "gemini-4-flash-preview"]);
    expect(pickFlashModel(["models/gemini-2.5-pro", "models/embedding-001"])).toBeNull();
  });
  it("bascule tout seul sur un autre modèle quand le premier est saturé", async () => {
    process.env.GEMINI_MODEL = "sature,libre";
    const tried: string[] = [];
    const out = await withModels(async (m) => {
      tried.push(m);
      if (m === "sature") throw new ApiError({ message: "high demand", status: 503 });
      return "ok:" + m;
    });
    expect(out).toBe("ok:libre");
    expect(tried).toEqual(["sature", "libre"]);
  });
  it("réessaie après une courte attente si tous les modèles sont saturés", async () => {
    process.env.GEMINI_MODEL = "x1,x2";
    let calls = 0;
    const out = await withModels(async (m) => {
      calls++;
      if (calls <= 2) throw new ApiError({ message: "quota", status: 429 });
      return m;
    });
    expect(calls).toBe(3);
    expect(out).toBe("x1");
  });
  it("ne réessaie pas une erreur définitive (clé invalide)", async () => {
    process.env.GEMINI_MODEL = "y1,y2";
    let calls = 0;
    await expect(withModels(async () => { calls++; throw new ApiError({ message: "bad key", status: 400 }); })).rejects.toThrow();
    expect(calls).toBe(1);
    delete process.env.GEMINI_MODEL;
  });
});

describe("voix naturelle : requête envoyée à Google", () => {
  it("passe par l'API v1beta avec speechConfig et renvoie un MP3", async () => {
    process.env.GEMINI_API_KEY = "cle-de-test";
    process.env.GEMINI_TTS_MODEL = "gemini-tts-test";
    const realFetch = globalThis.fetch;
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const pcm = Buffer.alloc(24000 * 2 * 0.3).toString("base64");
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!url.includes("generativelanguage.googleapis.com")) return realFetch(input, init);
      calls.push({ url, body: JSON.parse(String(init?.body ?? "{}")) });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/L16;codec=pcm;rate=24000", data: pcm } }] } }] }), { headers: { "Content-Type": "application/json" } });
    }) as typeof fetch;
    try {
      const { synthesize } = await import("@/lib/ai/tts");
      const mp3 = await synthesize("Hello everyone.", "en"); // anglais : Kore (Gemini)
      expect(calls[0].url).toContain("/v1beta/models/gemini-tts-test:generateContent");
      const cfg = calls[0].body.generationConfig as { responseModalities: string[]; speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: string } } } };
      expect(cfg.responseModalities).toEqual(["AUDIO"]);
      expect(cfg.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe("Kore"); // voix de femme
      // le texte SEUL est envoyé : aucune consigne qui serait lue à voix haute avant le contenu
      const contents = calls[0].body.contents as { parts: { text: string }[] }[];
      expect(contents).toHaveLength(1);
      expect(contents[0].parts).toEqual([{ text: "Hello everyone." }]);
      expect(mp3.length).toBeGreaterThan(500);
      expect(mp3[0] === 0xff || mp3.subarray(0, 3).toString() === "ID3").toBe(true);
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_TTS_MODEL;
    }
  });
});

describe("voix naturelle : fin de lecture propre", () => {
  const RATE = 24000;
  const tone = (ms: number, amp: number) => Array.from({ length: (RATE * ms) / 1000 }, (_, i) => Math.round(Math.sin(i / 6) * amp));
  const hiss = (ms: number, amp: number) => Array.from({ length: (RATE * ms) / 1000 }, (_, i) => ((i * 7919) % 200 - 100) * (amp / 100));
  const zeros = (ms: number) => Array((RATE * ms) / 1000).fill(0);
  const rmsOf = (a: ArrayLike<number>, from: number, to: number) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from)); };

  it("retire le bruit isolé et le souffle après le dernier mot, sans couper la parole", async () => {
    const { cleanPcm } = await import("@/lib/ai/tts");
    const speech = [...tone(800, 9000), ...zeros(120), ...tone(600, 9000)];
    const input = Int16Array.from([...speech, ...zeros(500), ...tone(120, 7000), ...hiss(900, 400)]);
    const out = cleanPcm(input, RATE);
    // toute la parole est conservée
    expect(out.length).toBeGreaterThanOrEqual(speech.length);
    expect(rmsOf(out, speech.length - RATE * 0.3, speech.length - RATE * 0.1)).toBeGreaterThan(5000);
    // le bruit (0,5 s après la parole) a disparu
    expect(out.length).toBeLessThan(speech.length + RATE * 0.5);
    // fin douce : les 150 dernières ms sont un silence parfait, et le fondu évite le « clic »
    expect(Array.from(out.slice(-RATE * 0.15)).every((v) => v === 0)).toBe(true);
    const lastSound = out.length - RATE * 0.15 - 1;
    expect(Math.abs(out[lastSound])).toBeLessThan(400);
  });

  it("atténue le souffle entre les mots sans toucher à la parole", async () => {
    const { denoisePcm } = await import("@/lib/ai/tts");
    // phrase, pause avec souffle, consonne douce (« s ») collée au mot, phrase
    const input = Int16Array.from([...tone(700, 9000), ...hiss(500, 300), ...tone(600, 9000), ...hiss(60, 1500), ...tone(500, 9000), ...hiss(400, 300)]);
    const out = denoisePcm(input, RATE);
    const ms = (x: number) => Math.round((RATE * x) / 1000);
    // parole conservée (±5 %)
    expect(rmsOf(out, ms(100), ms(600)) / rmsOf(input, ms(100), ms(600))).toBeGreaterThan(0.95);
    // souffle au milieu de la pause atténué d'au moins 12 dB
    expect(rmsOf(out, ms(950), ms(1150))).toBeLessThan(rmsOf(input, ms(950), ms(1150)) / 4);
    // consonne douce juste après un mot : gardée (maintien de la porte)
    const c0 = ms(700 + 500 + 600);
    expect(rmsOf(out, c0, c0 + ms(60))).toBeGreaterThan(rmsOf(input, c0, c0 + ms(60)) * 0.7);
  });

  it("retire aussi le souffle PENDANT la parole (réduction spectrale), sans abîmer la voix", async () => {
    const { denoisePcm } = await import("@/lib/ai/tts");
    let seed = 3;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
    // phrases (avec pauses) + souffle continu sur toute la durée
    const clean = Int16Array.from([...tone(800, 9000), ...zeros(300), ...tone(700, 9000), ...zeros(300), ...tone(900, 9000), ...zeros(300)]);
    const noisy = Int16Array.from(clean, (v) => v + Math.round(rnd() * 600));
    const ref = denoisePcm(clean, RATE), out = denoisePcm(noisy, RATE);
    const ms = (x: number) => Math.round((RATE * x) / 1000);
    const resid = (from: number, to: number) => rmsOf(Int16Array.from(out.slice(from, to), (v, i) => v - ref[from + i]), 0, to - from);
    const noiseIn = 600 / Math.sqrt(3);
    expect(resid(ms(100), ms(700))).toBeLessThan(noiseIn / 2); // pendant la parole : souffle divisé par 2 au moins (−6 dB)
    expect(resid(ms(850), ms(1050))).toBeLessThan(noiseIn / 5); // dans les pauses : −14 dB au moins
    expect(rmsOf(out, ms(100), ms(700)) / rmsOf(ref, ms(100), ms(700))).toBeGreaterThan(0.95); // voix conservée
  });

  it("retire le décalage continu (source de clics)", async () => {
    const { denoisePcm } = await import("@/lib/ai/tts");
    const input = Int16Array.from(tone(1000, 6000).map((v) => v + 3000));
    const out = denoisePcm(input, RATE);
    const mean = Array.from(out.slice(RATE * 0.2)).reduce((x, y) => x + y, 0) / (out.length - RATE * 0.2);
    expect(Math.abs(mean)).toBeLessThan(100);
  });

  it("ne touche pas à un dernier mot normal", async () => {
    const { cleanPcm } = await import("@/lib/ai/tts");
    const speech = [...tone(700, 9000), ...zeros(100), ...tone(400, 9000)];
    const out = cleanPcm(Int16Array.from([...speech, ...zeros(300)]), RATE);
    expect(rmsOf(out, speech.length - RATE * 0.25, speech.length - RATE * 0.07)).toBeGreaterThan(5000);
  });
});

describe("tuteur rapide : réflexion minimale", () => {
  it("Gemini 3+ : niveau MINIMAL ; Gemini 2.x : budget 0", async () => {
    const { fastThinking } = await import("@/lib/ai/gemini");
    expect(fastThinking("gemini-3-flash")).toEqual({ thinkingLevel: "MINIMAL" });
    expect(fastThinking("gemini-3.5-flash-lite")).toEqual({ thinkingLevel: "MINIMAL" });
    expect(fastThinking("gemini-2.5-flash")).toEqual({ thinkingBudget: 0 });
  });
});

describe("tuteur rapide : choix du modèle", () => {
  it("met les modèles flash-lite en premier", async () => {
    const { rankTutorModels } = await import("@/lib/ai/gemini");
    const r = rankTutorModels(["models/gemini-3-flash", "models/gemini-3-flash-lite", "models/gemini-2.5-flash", "models/gemini-2.5-flash-lite"]);
    expect(r[0]).toBe("gemini-3-flash-lite");
    expect(r.indexOf("gemini-3-flash")).toBeGreaterThan(r.indexOf("gemini-2.5-flash-lite"));
  });
});

describe("voix de secours Piper (serveur, illimitée)", () => {
  it("français : Siwis en priorité, Google jamais appelé (pas de souffle)", async () => {
    process.env.GEMINI_API_KEY = "cle-de-test";
    process.env.GEMINI_TTS_MODEL = "gemini-tts-test";
    const realFetch = globalThis.fetch;
    let google = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!url.includes("generativelanguage.googleapis.com")) return realFetch(input, init);
      google++;
      return new Response(JSON.stringify({ error: { code: 429, message: "Quota exceeded", status: "RESOURCE_EXHAUSTED" } }), { status: 429, headers: { "Content-Type": "application/json" } });
    }) as typeof fetch;
    try {
      const { synthesize } = await import("@/lib/ai/tts");
      const mp3 = await synthesize("Le résumé est prêt.", "fr");
      expect(mp3.length).toBeGreaterThan(5000);
      expect(google).toBe(0);
      await expect(synthesize("Hello.", "en")).rejects.toThrow(); // anglais : Google seul (ici refusé)
      expect(google).toBeGreaterThan(0);
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_TTS_MODEL;
    }
  }, 60_000);

  it("voix Siwis : pauses vraiment silencieuses (pas de souffle de fond)", async () => {
    const { synthesizePiper } = await import("@/lib/ai/piper");
    const { pcm, rate } = synthesizePiper("La photosynthèse transforme la lumière du soleil en énergie chimique. Elle se déroule dans les chloroplastes.");
    const w = Math.round(rate * 0.02);
    const levels: number[] = [];
    for (let i = 0; i + w <= pcm.length; i += w) {
      let sum = 0;
      for (let j = i; j < i + w; j++) sum += pcm[j] * pcm[j];
      levels.push(20 * Math.log10(Math.sqrt(sum / w) / 32768 + 1e-9));
    }
    levels.sort((a, b) => a - b);
    expect(levels[Math.floor(levels.length * 0.05)]).toBeLessThan(-70); // l'ancienne voix restait vers −53 dB
    expect(levels[Math.floor(levels.length * 0.5)]).toBeGreaterThan(-35); // la parole, elle, est bien là
  }, 30_000);

  it("sans clé Google : génère un MP3 en français rapidement", async () => {
    const { synthesize } = await import("@/lib/ai/tts");
    const text = "La photosynthèse transforme la lumière du soleil en énergie chimique.";
    const t0 = Date.now();
    const mp3 = await synthesize(text, "fr");
    const ms = Date.now() - t0;
    expect(mp3.length).toBeGreaterThan(10_000); // ≈ 4 s de parole
    expect(mp3[0] === 0xff || mp3.subarray(0, 3).toString() === "ID3").toBe(true);
    expect(ms).toBeLessThan(8000); // chargement du modèle compris
    const t1 = Date.now();
    await synthesize("Elle se déroule dans les chloroplastes.", "fr");
    expect(Date.now() - t1).toBeLessThan(1500); // modèle déjà chargé : quasi instantané
  }, 30_000);

  it("plan de lecture : 1er passage court, puis de plus en plus long, sans couper de mot", async () => {
    const { planChunks } = await import("@/lib/chunks");
    const text = "Les indépendances africaines\nEntre 1956 et 1975, la plupart des pays africains accèdent à l'indépendance. " + "Le Rwanda devient indépendant le 1er juillet 1962, après une longue période de domination coloniale belge. ".repeat(8);
    const c = planChunks(text);
    expect(c[0].length).toBeLessThanOrEqual(120);
    expect(c[1].length).toBeLessThanOrEqual(260);
    expect(c.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " ").trim());
  });
});

describe("empreinte dans l'application Android", () => {
  it("l'origine acceptée correspond exactement au certificat publié dans assetlinks.json", async () => {
    const fs = await import("node:fs");
    const { ANDROID_APP_ORIGIN, rp } = await import("@/lib/webauthn");
    const links = JSON.parse(fs.readFileSync("public/.well-known/assetlinks.json", "utf8"));
    const fp: string = links[0].target.sha256_cert_fingerprints[0];
    const hash = Buffer.from(fp.replace(/:/g, ""), "hex").toString("base64url");
    expect(ANDROID_APP_ORIGIN).toBe(`android:apk-key-hash:${hash}`);
    const { origin, rpID } = rp(new Request("https://scolaria-rw.vercel.app/api/lock/verify"));
    expect(origin).toEqual(["https://scolaria-rw.vercel.app", ANDROID_APP_ORIGIN]); // le site + notre appli signée, rien d'autre
    expect(rpID).toBe("scolaria-rw.vercel.app");
  });
});

describe("tableaux dans les cours", () => {
  it("PDF : les cellules d'un tableau sont séparées par « | », le texte courant reste intact", async () => {
    const fs = await import("node:fs");
    const { extractPdfText } = await import("@/lib/pdf");
    const r = await extractPdfText(new Uint8Array(fs.readFileSync("tests/fixtures/cours-tableau.pdf")));
    expect(r.ok && !r.scanned).toBe(true);
    if (!r.ok) return;
    expect(r.text).toContain("Pays | Date d'indépendance | Ancienne puissance | Premier dirigeant");
    expect(r.text).toContain("Congo (Léopoldville) | 30 juin 1960 | Belgique | Patrice Lumumba");
    expect(r.text).toContain("Entre 1956 et 1975, la plupart des pays africains accèdent à l'indépendance.");
    expect(r.text).not.toMatch(/Entre 1956 \|/); // pas de faux séparateur dans les paragraphes
    const t2 = await extractPdfText(new Uint8Array(fs.readFileSync("tests/fixtures/cours-texte.pdf")));
    expect(t2.ok && t2.text.includes("|")).toBe(false); // cours sans tableau : inchangé
  });

  it("texte collé depuis Word/Excel : colonnes (tabulations) → cellules « | »", async () => {
    const { cleanText } = await import("@/lib/pdf");
    expect(cleanText("Titre\nPays\tCapitale\nRwanda\tKigali\nTexte libre.")).toBe("Titre\nPays | Capitale\nRwanda | Kigali\nTexte libre.");
  });

  it("une ligne de tableau dont une valeur n'est pas dans le cours est écartée", async () => {
    const { groundTable, normalize } = await import("@/lib/ai/grounding");
    const course = normalize("Pays | Capitale\nRwanda | Kigali\nBurundi | Gitega");
    const t = groundTable({ title: "x", explanation: "y", headers: ["Country", "Capital"], rows: [["Rwanda", "Kigali"], ["Kenya", "Nairobi"], ["Burundi", "Gitega"]] }, course);
    expect(t?.rows).toEqual([["Rwanda", "Kigali"], ["Burundi", "Gitega"]]); // en-têtes traduits acceptés, ligne inventée retirée
    expect(groundTable({ title: "x", explanation: "y", headers: ["A"], rows: [["Inventé"]] }, course)).toBeNull();
  });

  it("PowerPoint : le contenu long est réparti sur plusieurs diapositives", async () => {
    const { paginate } = await import("@/lib/pptx");
    const pages = paginate(Array.from({ length: 10 }, () => "x".repeat(200)), (x) => x.length, 520, 3);
    expect(pages.map((p) => p.length)).toEqual([2, 2, 2, 2, 2]);
    expect(paginate(["un seul très long bloc".repeat(100)], (x) => x.length, 100, 3)).toHaveLength(1); // jamais de page vide
  });
});

describe("page Statistiques", () => {
  it("réservée aux comptes listés dans ADMIN_USER_IDS", async () => {
    const { isAdmin } = await import("@/lib/admin");
    delete process.env.ADMIN_USER_IDS;
    expect(isAdmin("abc")).toBe(false);
    process.env.ADMIN_USER_IDS = " abc , def";
    expect(isAdmin("abc")).toBe(true);
    expect(isAdmin("def")).toBe(true);
    expect(isAdmin("xyz")).toBe(false);
    expect(isAdmin("")).toBe(false);
    delete process.env.ADMIN_USER_IDS;
  });
});
