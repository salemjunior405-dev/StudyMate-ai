/**
 * Réponses simulées pour les tests automatisés en local (AI_MOCK=1).
 * Désactivé automatiquement sur Vercel (voir env.aiMock). Ne jamais activer en production.
 */
function sentences(course: string): string[] {
  const s = course.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 20);
  return s.length ? s : [course.slice(0, 200)];
}

/** Lignes « a | b | c » consécutives du cours → tableau ; une ligne inventée est ajoutée (elle doit être écartée). */
function mockTables(course: string) {
  const lines = course.split("\n").filter((l) => l.includes(" | ")).map((l) => l.split(" | ").map((c) => c.trim()));
  if (lines.length < 2) return [];
  const [headers, ...rows] = lines;
  return [{
    title: "Tableau du cours (mode test)",
    headers,
    rows: [...rows, headers.map((_, i) => `Valeur inventée ${i + 1}`)],
    explanation: `Ce tableau compte ${rows.length} lignes.`,
  }];
}

export const fixtures = {
  summary: (course: string) => {
    const s = sentences(course);
    return {
      title: "Résumé (mode test)",
      overview: s.slice(0, 3).join(" "),
      essentials: s.slice(0, 5).map((x, i) => ({ concept: `Notion ${i + 1}`, explanation: x })),
      definitions: [
        { term: "Extrait", definition: s[0], source_quote: s[0] },
        { term: "Inventé", definition: "Définition absente du cours", source_quote: "cette phrase n'existe pas dans le cours fourni" },
      ],
      key_points: s.slice(0, 5),
      gaps: ["Mode test : aucune analyse réelle."],
      tables: mockTables(course),
    };
  },
  quiz: (course: string) => {
    const s = sentences(course);
    return {
      questions: Array.from({ length: 10 }, (_, i) => ({
        question: `Question ${i + 1} : quelle phrase figure dans le cours ?`,
        options: [s[i % s.length], "Option fausse A", "Option fausse B", "Option fausse C"].map((o, j, arr) => arr[(j + i) % 4]),
        correct_index: (4 - (i % 4)) % 4,
        explanation: "Cette phrase est tirée du cours.",
        source_quote: s[i % s.length],
      })),
    };
  },
  flashcards: (course: string) => {
    const s = sentences(course);
    return { cards: s.slice(0, 8).map((x, i) => ({ front: `Carte ${i + 1} : que dit le cours ?`, back: x, source_quote: x })) };
  },
};

export const ocrText = "--- page 1 ---\nTexte simulé obtenu par OCR. La photosynthèse transforme l'énergie lumineuse en énergie chimique.";

export function tutorAnswer(question: string) {
  return `Réponse simulée à : « ${question} ».\n\n⚠️ Hors cours : ceci est le mode test, aucune IA n'est appelée.`;
}
