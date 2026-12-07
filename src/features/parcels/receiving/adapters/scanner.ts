// ============================================
// Scanner seam. The flow knows only this interface: a code comes in, the
// reducer decides what it means. Camera and scripted scanners are adapters.
// ============================================

import type { IScannerControls } from "@zxing/browser";

export interface Scanner {
  start(video: HTMLVideoElement, onCode: (code: string) => void): Promise<void>;
  stop(): void;
}

/**
 * Turns the DOMException a camera start rejects with into copy the user can act
 * on. The browser gives a precise name; the flow must not collapse them all
 * into "camera unavailable".
 */
export function describeCameraError(error: unknown): string {
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name?: unknown }).name ?? "")
      : "";
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Доступ к камере запрещён. Разрешите камеру в настройках Safari или введите трек вручную.";
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return "Камера не найдена. Введите трек вручную.";
    case "NotReadableError":
    case "TrackStartError":
      return "Камера занята другим приложением. Закройте его и попробуйте ещё раз.";
    case "SecurityError":
      return "Камера доступна только по HTTPS.";
    case "AbortError":
      return "Камера не запустилась. Попробуйте ещё раз или введите трек вручную.";
    default:
      return "Камера недоступна. Попробуйте ещё раз или введите трек вручную.";
  }
}

export function cameraScanner(): Scanner {
  let reader: import("@zxing/browser").BrowserMultiFormatReader | null = null;
  let controls: IScannerControls | null = null;

  return {
    async start(video, onCode) {
      if (!reader) {
        // ZXing is ~120 kB gzipped. Load it when the camera starts, not when
        // the parcel detail screen is opened: most sessions never scan.
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all(
          [import("@zxing/browser"), import("@zxing/library")],
        );
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.CODE_128,
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.QR_CODE,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.DATA_MATRIX,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        reader = new BrowserMultiFormatReader(hints);
      }

      const active = await reader.decodeFromConstraints(
        {
          video: {
            facingMode: "environment",
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        video,
        (result, error, callbackControls) => {
          if (result) {
            try {
              callbackControls?.stop();
            } catch {
              // already released
            }
            if (controls === callbackControls) controls = null;
            onCode(result.getText().trim());
            return;
          }
          if (error && error.name !== "NotFoundException") {
            console.warn("ZXing scan error:", error);
          }
        },
      );
      controls = active;
    },
    stop() {
      const active = controls;
      controls = null;
      try {
        active?.stop();
      } catch {
        // camera may already have been released
      }
    },
  };
}

/** Second adapter on the same seam: drives the flow in tests without a camera. */
export class ScriptedScanner implements Scanner {
  private onCode: ((code: string) => void) | null = null;
  starts = 0;
  stops = 0;

  async start(_video: HTMLVideoElement, onCode: (code: string) => void): Promise<void> {
    this.onCode = onCode;
    this.starts += 1;
  }

  stop(): void {
    this.onCode = null;
    this.stops += 1;
  }

  emit(code: string): void {
    this.onCode?.(code);
  }
}
