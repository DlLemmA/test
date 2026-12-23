import { describe, expect, it } from "vitest";
import { weightDraft } from "./weightDraft";

describe("weightDraft", () => {
  it("accepts a non-negative integer weight", () => {
    expect(weightDraft("120")).toEqual({ ok: true, value: 120 });
    expect(weightDraft(0)).toEqual({ ok: true, value: 0 });
  });

  it("rejects empty, fractional and negative values with one message", () => {
    const message = "Введите вес — целое число от 0 граммов.";
    expect(weightDraft("")).toMatchObject({ ok: false, message });
    expect(weightDraft("1.5")).toMatchObject({ ok: false, message });
    expect(weightDraft("-1")).toMatchObject({ ok: false, message });
    expect(weightDraft("abc")).toMatchObject({ ok: false, message });
  });
});
