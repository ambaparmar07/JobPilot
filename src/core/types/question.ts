export type QuestionCategory = "general" | "behavioral" | "technical" | "screener" | "custom";

export interface CustomQuestion {
  id?: string;
  key: string;
  value: string;
  category?: QuestionCategory;
  metadata?: Record<string, unknown>;
}
