import { z } from "zod";

/**
 * Deux niveaux de schémas :
 *  - *Api : envoyés à l'API (structured outputs) — sans contraintes de cardinalité
 *    que le format JSON-schema de l'API ne garantit pas ;
 *  - *Strict : validation métier appliquée après réception.
 */

export const SummaryApi = z.object({
  title: z.string(),
  overview: z.string().describe("3 à 6 phrases qui présentent le cours"),
  essentials: z.array(z.object({ concept: z.string(), explanation: z.string() })),
  definitions: z.array(
    z.object({
      term: z.string(),
      definition: z.string(),
      source_quote: z.string().describe("Extrait copié mot pour mot du cours qui contient cette définition"),
    }),
  ),
  key_points: z.array(z.string()),
  gaps: z.array(z.string()).describe("Points que le cours n'explique pas ou laisse ambigus ; liste vide si aucun"),
  tables: z
    .array(
      z.object({
        title: z.string(),
        headers: z.array(z.string()),
        rows: z.array(z.array(z.string())),
        explanation: z.string().describe("Ce que montre le tableau et ce qu'il faut en retenir, en phrases simples"),
      }),
    )
    .describe("Tableaux du cours remis au propre ; liste vide si le cours n'en contient pas"),
});
export type Summary = z.infer<typeof SummaryApi>;
export type SummaryTable = Summary["tables"][number];
/** `tables` est absent des résumés créés avant l'ajout des tableaux. */
export type SummaryStored = Omit<Summary, "tables"> & { definitions: (Summary["definitions"][number] & { verified: boolean })[]; tables?: SummaryTable[] };

export const QuizApi = z.object({
  questions: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()),
      correct_index: z.number().int(),
      explanation: z.string(),
      source_quote: z.string().describe("Extrait copié mot pour mot du cours qui justifie la bonne réponse"),
    }),
  ),
});
export const QuizStrict = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(1),
        options: z.array(z.string().min(1)).length(4),
        correct_index: z.number().int().min(0).max(3),
        explanation: z.string().min(1),
        source_quote: z.string(),
      }),
    )
    .length(10),
});
export type QuizQuestion = z.infer<typeof QuizStrict>["questions"][number] & { verified: boolean };

export const FlashcardsApi = z.object({
  cards: z.array(
    z.object({
      front: z.string(),
      back: z.string(),
      source_quote: z.string().describe("Extrait copié mot pour mot du cours qui contient la réponse"),
    }),
  ),
});
