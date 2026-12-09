import { describe, it, expect } from "vitest";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { SummaryApi, QuizApi, FlashcardsApi } from "@/lib/ai/schemas";

describe("schémas envoyés à l'API (structured outputs)", () => {
  for (const [name, schema] of Object.entries({ SummaryApi, QuizApi, FlashcardsApi })) {
    it(`${name} se convertit en JSON Schema strict`, () => {
      const f = betaZodOutputFormat(schema) as unknown as { type: string; schema: Record<string, unknown> };
      expect(f.type).toBe("json_schema");
      expect(f.schema.type).toBe("object");
      expect(f.schema.additionalProperties).toBe(false);
      const json = JSON.stringify(f.schema);
      expect(json).not.toMatch(/"minItems":\s*[2-9]|"maxItems"/);
    });
  }
  it("le parseur du SDK valide une réponse conforme", () => {
    const f = betaZodOutputFormat(FlashcardsApi) as unknown as { parse: (s: string) => unknown };
    expect(f.parse(JSON.stringify({ cards: [{ front: "Q", back: "R", source_quote: "S" }] }))).toEqual({ cards: [{ front: "Q", back: "R", source_quote: "S" }] });
  });
});
