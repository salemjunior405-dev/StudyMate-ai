import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { env } from "@/lib/env";
import { courseBlock } from "./prompts";
import * as mock from "./mock";

import { AIError } from "./errors";
import * as gemini from "./gemini";
export { AIError } from "./errors";

let client: Anthropic | null = null;
function getClient() {
  // Lit ANTHROPIC_API_KEY côté serveur uniquement.
  client ??= new Anthropic({ maxRetries: 2, timeout: 5 * 60 * 1000 });
  return client;
}

/** Modèles qui acceptent le repli serveur en cas de refus des classifieurs de sécurité. */
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1"]);
function fallbackParams(model: string) {
  return FALLBACK_MODELS.has(model)
    ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
    : {};
}

type Effort = "low" | "medium" | "high";

function mapError(e: unknown): never {
  if (e instanceof AIError) throw e;
  if (e instanceof Anthropic.APIError) {
    console.error("[ai] API error", e.status, e.message);
    if (e.status === 429) throw new AIError("rate_limited");
    throw new AIError("unavailable", e.message);
  }
  console.error("[ai] unexpected error", e);
  throw new AIError("unavailable");
}

/** Génération structurée (résumé, quiz, flashcards) à partir du texte d'un cours. */
export async function generateStructured<T extends z.ZodType>(opts: {
  schema: T;
  system: string;
  course: string;
  instruction: string;
  effort?: Effort;
  mockKey: keyof typeof mock.fixtures;
}): Promise<z.infer<T>> {
  if (env.aiMock()) return mock.fixtures[opts.mockKey](opts.course) as z.infer<T>;
  if (env.aiProvider() === "gemini") return gemini.generateStructured(opts);
  const model = env.aiModel();
  try {
    const res = await getClient().beta.messages.parse({
      model,
      max_tokens: 16000,
      ...fallbackParams(model),
      output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
      system: opts.system,
      messages: [
        {
          role: "user",
          content: [
            // Le cours est en tête et mis en cache : résumé, quiz et flashcards du même cours le réutilisent.
            { type: "text", text: courseBlock(opts.course), cache_control: { type: "ephemeral" } },
            { type: "text", text: opts.instruction },
          ],
        },
      ],
    });
    if (res.stop_reason === "refusal") throw new AIError("refused");
    if (res.stop_reason === "max_tokens") throw new AIError("truncated");
    if (!res.parsed_output) throw new AIError("invalid_output");
    return res.parsed_output as z.infer<T>;
  } catch (e) {
    mapError(e);
  }
}

/** OCR d'un PDF scanné : Claude lit le PDF (vision) et transcrit le texte. */
export async function ocrPdf(pdf: Uint8Array, instruction: string): Promise<{ text: string; truncated: boolean }> {
  if (env.aiMock()) return { text: mock.ocrText, truncated: false };
  if (env.aiProvider() === "gemini") return gemini.ocrPdf(pdf, instruction);
  const model = env.aiModel();
  try {
    const stream = getClient().beta.messages.stream({
      model,
      max_tokens: 64000,
      ...fallbackParams(model),
      output_config: { effort: "low" },
      messages: [
        {
          role: "user",
          content: [
            { type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(pdf).toString("base64") } },
            { type: "text", text: instruction },
          ],
        },
      ],
    });
    const res = await stream.finalMessage();
    if (res.stop_reason === "refusal") throw new AIError("refused");
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    if (!text || text.includes("NO_READABLE_TEXT")) throw new AIError("unreadable");
    return { text, truncated: res.stop_reason === "max_tokens" };
  } catch (e) {
    mapError(e);
  }
}

/** Tuteur : réponse en flux texte. Le cours est placé dans le système, mis en cache entre les tours. */
export function streamTutor(opts: {
  system: string;
  course: string;
  history: { role: "user" | "assistant"; content: string }[];
  question: string;
  effort: Effort;
  onDone: (fullText: string) => Promise<void>;
  onError: () => Promise<void>;
}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const model = env.aiModel();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      try {
        if (env.aiMock()) {
          for (const chunk of mock.tutorAnswer(opts.question).match(/[\s\S]{1,24}/g) ?? []) {
            full += chunk;
            controller.enqueue(encoder.encode(chunk));
          }
        } else if (env.aiProvider() === "gemini") {
          for await (const chunk of gemini.streamTutor(opts)) {
            full += chunk;
            controller.enqueue(encoder.encode(chunk));
          }
        } else {
          const stream = getClient().beta.messages.stream({
            model,
            max_tokens: 8000,
            ...fallbackParams(model),
            output_config: { effort: opts.effort },
            system: [
              { type: "text", text: opts.system },
              { type: "text", text: courseBlock(opts.course), cache_control: { type: "ephemeral" } },
            ],
            messages: [...opts.history, { role: "user", content: opts.question }],
          });
          for await (const event of stream) {
            if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
              full += event.delta.text;
              controller.enqueue(encoder.encode(event.delta.text));
            }
          }
          const final = await stream.finalMessage();
          if (final.stop_reason === "refusal") throw new AIError("refused");
        }
        await opts.onDone(full);
        controller.close();
      } catch (e) {
        console.error("[ai] tutor stream error", e);
        await opts.onError();
        controller.enqueue(encoder.encode("\n\n[[STUDYMATE_ERROR]]"));
        controller.close();
      }
    },
  });
}
