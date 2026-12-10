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
  const { pickFlashModel } = await import("@/lib/ai/gemini");
  it("prend le flash stable le plus récent", () => {
    expect(pickFlashModel(["models/gemini-2.0-flash", "models/gemini-2.5-flash", "models/gemini-2.5-flash-lite", "models/gemini-2.5-pro", "models/gemini-3-flash-preview"])).toBe("gemini-2.5-flash");
    expect(pickFlashModel(["models/gemini-2.5-flash", "models/gemini-3-flash"])).toBe("gemini-3-flash");
  });
  it("à défaut, un flash en préversion, jamais lite/image/tts", () => {
    expect(pickFlashModel(["models/gemini-3-flash-preview", "models/gemini-3-flash-image", "models/gemini-3-flash-lite"])).toBe("gemini-3-flash-preview");
    expect(pickFlashModel(["models/gemini-2.5-pro", "models/embedding-001"])).toBeNull();
  });
});
