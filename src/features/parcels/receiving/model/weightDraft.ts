import { z } from "zod";
import { numberFormField, parseForm, type FormResult } from "@/core/validation";

const weightDraftSchema = z.object({
  weight: numberFormField(
    z
      .number({ error: "Введите вес — целое число от 0 граммов." })
      .int("Введите вес — целое число от 0 граммов.")
      .min(0, "Введите вес — целое число от 0 граммов."),
  ),
});

export function weightDraft(raw: unknown): FormResult<number> {
  const result = parseForm(weightDraftSchema, { weight: raw });
  return result.ok ? { ok: true, value: result.value.weight } : result;
}
