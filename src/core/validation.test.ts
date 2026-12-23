import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ValidationError,
  assertValid,
  draftText,
  messageFromError,
  nullableNumberFormField,
  numberFormField,
  parseForm,
  textFormField,
} from "./validation";

const schema = z.object({
  name: textFormField(z.string().trim().min(1, "Укажите имя").max(5, "Слишком длинное")),
  weight: nullableNumberFormField(z.number().int("Целое число").min(0, "Не меньше нуля")),
  amount: numberFormField(z.number().positive("Больше нуля")),
});

describe("validation seam", () => {
  it("coerces Vue number-input values through text", () => {
    expect(draftText(null)).toBe("");
    expect(draftText(0)).toBe("0");
    expect(draftText(12.5)).toBe("12.5");
  });

  it("parses raw form values into typed output and reports nothing on success", () => {
    expect(parseForm(schema, { name: "  Товар ", weight: " 12 ", amount: "1.5" })).toEqual({
      ok: true,
      value: { name: "Товар", weight: 12, amount: 1.5 },
    });
    expect(parseForm(schema, { name: "Товар", weight: "", amount: 3 })).toEqual({
      ok: true,
      value: { name: "Товар", weight: null, amount: 3 },
    });
  });

  it("returns field-keyed errors and the first message", () => {
    const result = parseForm(schema, { name: " ", weight: "1.5", amount: "0" });
    expect(result).toEqual({
      ok: false,
      fields: ["name", "weight", "amount"],
      fieldErrors: {
        name: "Укажите имя",
        weight: "Целое число",
        amount: "Больше нуля",
      },
      message: "Укажите имя",
    });
  });

  it("keeps an explicit summary message when asked", () => {
    const result = parseForm(schema, { name: "", weight: 1, amount: 1 }, "Проверьте поля");
    expect(result).toMatchObject({ ok: false, message: "Проверьте поля" });
  });

  it("throws a user-facing ValidationError at boundaries", () => {
    expect(() => assertValid(schema, { name: "", weight: null, amount: 1 })).toThrow(
      ValidationError,
    );
    expect(() => assertValid(schema, { name: "", weight: null, amount: 1 })).toThrow("Укажите имя");
    expect(assertValid(schema, { name: "ok", weight: null, amount: 1 })).toEqual({
      name: "ok",
      weight: null,
      amount: 1,
    });
  });

  it("only exposes domain validation messages, not transport errors", () => {
    expect(messageFromError(new ValidationError("Поле обязательно"), "Сбой сети")).toBe(
      "Поле обязательно",
    );
    expect(messageFromError(new Error("fetch failed"), "Сбой сети")).toBe("Сбой сети");
  });
});
