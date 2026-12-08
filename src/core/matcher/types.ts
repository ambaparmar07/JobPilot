export interface FieldAttributes {
  id?: string;
  name?: string;
  placeholder?: string;
  type?: string;
  autocomplete?: string;
  ariaLabel?: string;
  dataAutomationId?: string;
  dataTestId?: string;
  labelTexts?: string[];
  contextTexts?: string[];
}

export interface FieldRule {
  key: string;
  patterns: RegExp[];
  negativePatterns?: RegExp[];
  attributes?: Record<string, string>;
  priority: number;
}

export interface MatchResult {
  matched: boolean;
  profileKey: string | null;
  value: string | null;
  isCustom?: boolean;
  score?: number;
  reason?: string;
  rule?: FieldRule;
}
