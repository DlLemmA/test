import { describe, expect, it } from "vitest";
import { describeCameraError, pickBestCode, reticleCrop, type ScanCandidate } from "./scanner";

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

  it("reports a scanner engine load failure separately from camera access", () => {
    expect(describeCameraError(named("ScannerLoadError"))).toContain("сканер штрихкодов");
  });

  it("falls back without leaking an empty or generic browser string", () => {
    expect(describeCameraError(new Error("boom"))).toBe(
      "Камера недоступна. Попробуйте ещё раз или введите трек вручную.",
    );
    expect(describeCameraError(null)).toContain("Камера недоступна");
  });
});

function candidate(text: string, format: string, centerX = 0.5, centerY = 0.5): ScanCandidate {
  return { text, format, centerX, centerY };
}

describe("pickBestCode", () => {
  it("prefers the linear track code when a label also carries a QR", () => {
    expect(
      pickBestCode([
        candidate("https://example.test/qr", "QRCode", 0.5, 0.5),
        candidate("TRACK-1", "Code128", 0.62, 0.55),
      ]),
    ).toBe("TRACK-1");
  });

  it("prefers the symbol nearest the reticle among the same format", () => {
    expect(
      pickBestCode([
        candidate("EDGE", "Code128", 0.05, 0.05),
        candidate("CENTRE", "Code128", 0.52, 0.48),
      ]),
    ).toBe("CENTRE");
  });

  it("normalises native formats and ignores empty reads", () => {
    expect(
      pickBestCode([
        candidate("   ", "code_128"),
        candidate(" TRACK-2 ", "code_128"),
        candidate("5900000000000", "ean_13"),
      ]),
    ).toBe("TRACK-2");
  });

  it("returns null when nothing decoded", () => {
    expect(pickBestCode([])).toBeNull();
  });
});

describe("reticleCrop", () => {
  it("crops the centred reticle region of a portrait stream", () => {
    expect(reticleCrop(1080, 1920, 4 / 3, 0.86)).toEqual({
      sx: 76,
      sy: 612,
      sw: 929,
      sh: 697,
    });
  });

  it("crops the sides of a wide landscape stream", () => {
    expect(reticleCrop(1920, 1080, 4 / 3, 0.86)).toEqual({
      sx: 341,
      sy: 76,
      sw: 1238,
      sh: 929,
    });
  });
});
