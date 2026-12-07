import { describe, expect, it } from "vitest";
import { describeCameraError } from "./scanner";

function named(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

describe("describeCameraError", () => {
  it("tells the user that camera access is blocked", () => {
    expect(describeCameraError(named("NotAllowedError"))).toContain("запрещён");
  });

  it("distinguishes a missing camera", () => {
    expect(describeCameraError(named("NotFoundError"))).toContain("не найдена");
    expect(describeCameraError(named("OverconstrainedError"))).toContain("не найдена");
  });

  it("explains that another app holds the camera", () => {
    expect(describeCameraError(named("NotReadableError"))).toContain("занята");
  });

  it("reports the secure-context requirement", () => {
    expect(describeCameraError(named("SecurityError"))).toContain("HTTPS");
  });

  it("falls back without leaking an empty or generic browser string", () => {
    expect(describeCameraError(new Error("boom"))).toBe(
      "Камера недоступна. Попробуйте ещё раз или введите трек вручную.",
    );
    expect(describeCameraError(null)).toContain("Камера недоступна");
  });
});
