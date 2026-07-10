export type Language = "en" | "bn";

export type LimitOperator = "lim x->a" | "x->a+" | "x->a-" | "x->inf" | "x->-inf";

export interface PresetExpression {
  expression: string;
  target: string;
  operator: LimitOperator;
  nameEn: string;
  nameBn: string;
}

export interface RecentCalculation {
  expression: string;
  target: string;
  operator: LimitOperator;
  timestamp: number;
}

export interface LimitResult {
  success: boolean;
  operator: LimitOperator;
  expression: string;
  targetStr: string;
  targetVal: number; // Numeric target value (Infinity, -Infinity or number)
  evaluatedValue: string; // "2", "Infinity", "DNE", etc.
  lhl: string;
  rhl: string;
  isDne: boolean;
  dneReason?: string;
  points: { x: number; y: number }[];
  lhlPoints: { x: number; y: number }[];
  rhlPoints: { x: number; y: number }[];
  exactPoint?: { x: number; y: number | null };
}

export interface ExplanationResponse {
  success: boolean;
  latexFormula: string;
  exactAnswer: string;
  isDNE: boolean;
  dneReason: string;
  steps: string[];
  fullExplanationMarkdown: string;
}
