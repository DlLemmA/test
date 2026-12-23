// ============================================
// Validation — one thin seam around Zod.
// Domain schemas own the rules; forms get raw-value coercion, field-keyed
// errors and boundary assertions without re-implementing any check.
// ============================================

import { z } from "zod";

export type FormIssue = {
  path: string;
  message: string;
};

export type FormFailure = {
  ok: false;
  /** Invalid field keys in issue order (e.g. `boxWeightG`, `tracks.1`). */
  fields: string[];
  /** First message per field key. */
  fieldErrors: Record<string, string>;
  message: string;
};

export type FormResult<T> = { ok: true; value: T } | FormFailure;

export class ValidationError extends Error {
  readonly issues: FormIssue[];

  constructor(message: string, issues: FormIssue[] = []) {
    super(message);
    this.name = "ValidationError";
    this.issues = issues;
  }
}

/** Vue number inputs hand back numbers or "" — validation always sees text. */
export function draftText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function toFormIssues(error: z.ZodError): FormIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map((part) => String(part)).join("."),
    message: issue.message,
  }));
}

/** Run a Zod schema on raw form values and expose field-keyed failures. */
export function parseForm<S extends z.ZodType>(
  schema: S,
  input: unknown,
  message?: string,
): FormResult<z.output<S>> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };

  const issues = toFormIssues(result.error);
  const fields: string[] = [];
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path || "__form";
    if (!(key in fieldErrors)) {
      fields.push(key);
      fieldErrors[key] = issue.message;
    }
  }
  return {
    ok: false,
    fields,
    fieldErrors,
    message: message ?? issues[0]?.message ?? "Некорректные данные",
  };
}

/** Validate at a write boundary and throw a user-facing error on failure. */
export function assertValid<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issues = toFormIssues(result.error);
  throw new ValidationError(issues[0]?.message ?? "Некорректные данные", issues);
}

/** Keep domain validation messages; hide transport/technical ones behind copy. */
export function messageFromError(error: unknown, fallback: string): string {
  return error instanceof ValidationError ? error.message : fallback;
}

/** Raw text field: accepts number/null from Vue, trims, then applies the schema. */
export function textFormField(schema: z.ZodString) {
  return z.preprocess((value) => draftText(value).trim(), schema);
}

/** Raw optional text field: empty becomes null, non-empty is trimmed. */
export function nullableTextFormField(schema: z.ZodString) {
  return z.preprocess((value) => {
    const text = draftText(value).trim();
    return text === "" ? null : text;
  }, schema.nullable());
}

/** Raw required number field: empty or non-numeric becomes NaN and fails the schema. */
export function numberFormField(schema: z.ZodNumber) {
  return z.preprocess((value) => {
    const text = draftText(value).trim();
    return text === "" ? Number.NaN : Number(text);
  }, schema);
}

/** Raw optional number field: empty becomes null. */
export function nullableNumberFormField(schema: z.ZodNumber) {
  return z.preprocess((value) => {
    const text = draftText(value).trim();
    return text === "" ? null : Number(text);
  }, schema.nullable());
}
