export type AIErrorCode = "refused" | "unavailable" | "invalid_output" | "truncated" | "unreadable" | "rate_limited";
export class AIError extends Error {
  constructor(public code: AIErrorCode, message?: string) {
    super(message ?? code);
  }
}
