// ============================================
// Scanner seam. The flow knows only this interface: a code comes in, the
// reducer decides what it means. Camera and scripted scanners are adapters.
// ============================================

import type { ReadResult, ReaderOptions } from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";

export interface Scanner {
  start(video: HTMLVideoElement, onCode: (code: string) => void): Promise<void>;
  stop(): void;
  /** Optional torch control used by the camera adapter. */
  torchAvailable?(): boolean;
  setTorch?(on: boolean): Promise<void>;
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
    case "ScannerLoadError":
      return "Не удалось загрузить сканер штрихкодов. Проверьте соединение или введите трек вручную.";
    case "AbortError":
      return "Камера не запустилась. Попробуйте ещё раз или введите трек вручную.";
    default:
      return "Камера недоступна. Попробуйте ещё раз или введите трек вручную.";
  }
}

const TARGET_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 30 },
  },
};

/** ~22 attempts/s instead of ZXing's default 2 attempts/s. */
const MIN_SCAN_INTERVAL_MS = 45;
/** Every fourth attempt searches the whole frame instead of the reticle ROI. */
const FULL_FRAME_EVERY = 4;
/** Cap decode input so a 4K stream cannot stall the main thread. */
const MAX_SCAN_SIDE = 1600;
/** The reticle covers 76% of the view; add a margin so moving codes catch. */
const RETICLE_COVERAGE = 0.86;

const NATIVE_FORMATS = [
  "code_128",
  "code_39",
  "code_93",
  "itf",
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "qr_code",
  "data_matrix",
  "aztec",
  "pdf417",
] as const;

const READER_OPTIONS: ReaderOptions = {
  formats: [
    "Code128",
    "Code39",
    "Code93",
    "ITF",
    "EAN13",
    "EAN8",
    "UPCA",
    "UPCE",
    "DataMatrix",
    "QRCode",
    "Aztec",
    "PDF417",
  ],
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  minLineCount: 2,
  maxNumberOfSymbols: 4,
  textMode: "Plain",
};

export type ScanCandidate = {
  text: string;
  format: string;
  /** Decoded symbol centre in 0..1 image coordinates. */
  centerX: number;
  centerY: number;
};

function formatPriority(format: string): number {
  const key = format.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (key === "code128") return 0;
  if (["code39", "code39std", "code39ext", "code93", "itf", "itf14", "codabar"].includes(key)) {
    return 1;
  }
  if (["qrcode", "microqrcode", "datamatrix", "aztec", "pdf417", "maxicode"].includes(key)) {
    return 2;
  }
  return 3;
}

/**
 * Labels often carry several symbols (shipping Code 128, product EAN, QR).
 * Prefer the linear tracking formats, then the symbol closest to the reticle.
 */
export function pickBestCode(candidates: readonly ScanCandidate[]): string | null {
  const usable = candidates
    .map((candidate) => ({ ...candidate, text: candidate.text.trim() }))
    .filter((candidate) => candidate.text.length > 0);
  if (usable.length === 0) return null;
  usable.sort((a, b) => {
    const priority = formatPriority(a.format) - formatPriority(b.format);
    if (priority !== 0) return priority;
    const distanceA = Math.hypot(a.centerX - 0.5, a.centerY - 0.5);
    const distanceB = Math.hypot(b.centerX - 0.5, b.centerY - 0.5);
    return distanceA - distanceB;
  });
  return usable[0]!.text;
}

/**
 * Source rectangle matching the reticle inside an object-fit: cover preview.
 * Mirrored previews stay centred, so the crop needs no horizontal flip.
 */
export function reticleCrop(
  videoWidth: number,
  videoHeight: number,
  displayAspect = 4 / 3,
  coverage = RETICLE_COVERAGE,
): { sx: number; sy: number; sw: number; sh: number } {
  const width = Math.max(1, videoWidth);
  const height = Math.max(1, videoHeight);
  const safeAspect = displayAspect > 0 ? displayAspect : 4 / 3;
  let visibleWidth = width;
  let visibleHeight = height;
  if (width / height > safeAspect) {
    visibleWidth = height * safeAspect;
  } else {
    visibleHeight = width / safeAspect;
  }
  const cropWidth = Math.min(width, Math.max(1, Math.round(visibleWidth * coverage)));
  const cropHeight = Math.min(height, Math.max(1, Math.round(visibleHeight * coverage)));
  return {
    sx: Math.max(0, Math.round((width - cropWidth) / 2)),
    sy: Math.max(0, Math.round((height - cropHeight) / 2)),
    sw: cropWidth,
    sh: cropHeight,
  };
}

type NativeBarcode = {
  rawValue: string;
  format: string;
  boundingBox?: { x: number; y: number; width: number; height: number };
};

type NativeDetector = {
  detect(source: HTMLVideoElement): Promise<readonly NativeBarcode[]>;
};

type NativeDetectorCtor = {
  new (options?: { formats?: string[] }): NativeDetector;
  getSupportedFormats?: () => Promise<readonly string[]>;
};

type ZxingReader = (image: ImageData, options: ReaderOptions) => Promise<ReadResult[]>;

type ScanEngine =
  | { kind: "native"; detector: NativeDetector }
  | { kind: "zxing"; read: ZxingReader };

let nativeDetectorPromise: Promise<NativeDetector | null> | null = null;
let zxingReaderPromise: Promise<ZxingReader> | null = null;
let enginePromise: Promise<ScanEngine> | null = null;

function loadNativeDetector(): Promise<NativeDetector | null> {
  if (!nativeDetectorPromise) {
    nativeDetectorPromise = (async () => {
      const Ctor = (globalThis as typeof globalThis & { BarcodeDetector?: NativeDetectorCtor })
        .BarcodeDetector;
      if (!Ctor) return null;
      try {
        const supported = Ctor.getSupportedFormats ? await Ctor.getSupportedFormats() : null;
        const formats = supported
          ? NATIVE_FORMATS.filter((format) => supported.includes(format))
          : [...NATIVE_FORMATS];
        if (formats.length === 0) return null;
        return new Ctor({ formats: [...formats] });
      } catch {
        return null;
      }
    })().catch(() => null);
  }
  return nativeDetectorPromise;
}

function loadZxingReader(): Promise<ZxingReader> {
  if (!zxingReaderPromise) {
    zxingReaderPromise = import("zxing-wasm/reader")
      .then(async (module) => {
        await module.prepareZXingModule({
          overrides: { locateFile: () => wasmUrl },
          fireImmediately: true,
        });
        return (image: ImageData, options: ReaderOptions) => module.readBarcodes(image, options);
      })
      .catch((error: unknown) => {
        zxingReaderPromise = null;
        throw error;
      });
  }
  return zxingReaderPromise;
}

function loadEngine(): Promise<ScanEngine> {
  if (!enginePromise) {
    enginePromise = (async (): Promise<ScanEngine> => {
      // Chrome on Android ships a native, hardware-accelerated detector. iOS
      // Safari does not yet, so it falls back to ZXing-C++ compiled to WASM.
      const detector = await loadNativeDetector();
      if (detector) return { kind: "native", detector };
      const read = await loadZxingReader();
      return { kind: "zxing", read };
    })().catch((error: unknown) => {
      enginePromise = null;
      throw error;
    });
  }
  return enginePromise;
}

function scannerLoadError(cause: unknown): Error {
  const error = new Error("Scanner engine failed to load");
  error.name = "ScannerLoadError";
  (error as Error & { cause?: unknown }).cause = cause;
  return error;
}

function stopStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // track may already be stopped
    }
  }
}

function torchCapable(track: MediaStreamTrack | null | undefined): boolean {
  if (!track?.getCapabilities) return false;
  try {
    const capabilities = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
    return Boolean(capabilities?.torch);
  } catch {
    return false;
  }
}

function streamTorchAvailable(stream: MediaStream | null): boolean {
  return Boolean(stream?.getVideoTracks().some((track) => torchCapable(track)));
}

async function setStreamTorch(stream: MediaStream, on: boolean): Promise<void> {
  const track = stream.getVideoTracks().find((candidate) => torchCapable(candidate));
  if (!track) throw new Error("Torch is not supported");
  await track.applyConstraints({
    advanced: [{ torch: on }],
  } as unknown as MediaTrackConstraints);
}

async function applyCameraTuning(stream: MediaStream): Promise<void> {
  const track = stream.getVideoTracks()[0];
  if (!track?.getCapabilities || !track.applyConstraints) return;
  let capabilities: MediaTrackCapabilities & {
    focusMode?: string[];
    exposureMode?: string[];
    whiteBalanceMode?: string[];
  };
  try {
    capabilities = track.getCapabilities() as typeof capabilities;
  } catch {
    return;
  }
  const advanced: Record<string, string>[] = [];
  if (capabilities.focusMode?.includes("continuous")) advanced.push({ focusMode: "continuous" });
  if (capabilities.exposureMode?.includes("continuous")) {
    advanced.push({ exposureMode: "continuous" });
  }
  if (capabilities.whiteBalanceMode?.includes("continuous")) {
    advanced.push({ whiteBalanceMode: "continuous" });
  }
  if (advanced.length === 0) return;
  try {
    await track.applyConstraints({ advanced } as unknown as MediaTrackConstraints);
  } catch {
    // Safari and older WebKit reject advanced constraints; keep defaults.
  }
}

function centerOfRect(
  rect: { x: number; y: number; width: number; height: number } | undefined,
  width: number,
  height: number,
): [number, number] {
  if (!rect || width <= 0 || height <= 0) return [0.5, 0.5];
  return [(rect.x + rect.width / 2) / width, (rect.y + rect.height / 2) / height];
}

function centerOfResult(result: ReadResult, width: number, height: number): [number, number] {
  if (width <= 0 || height <= 0) return [0.5, 0.5];
  const { topLeft, topRight, bottomLeft, bottomRight } = result.position;
  const centerX = (topLeft.x + topRight.x + bottomLeft.x + bottomRight.x) / 4;
  const centerY = (topLeft.y + topRight.y + bottomLeft.y + bottomRight.y) / 4;
  if (!Number.isFinite(centerX) || !Number.isFinite(centerY)) return [0.5, 0.5];
  return [centerX / width, centerY / height];
}

async function detectNative(
  detector: NativeDetector,
  video: HTMLVideoElement,
): Promise<string | null> {
  const results = await detector.detect(video);
  const candidates = results.map((result) => {
    const [centerX, centerY] = centerOfRect(
      result.boundingBox,
      video.videoWidth,
      video.videoHeight,
    );
    return {
      text: result.rawValue ?? "",
      format: result.format ?? "",
      centerX,
      centerY,
    };
  });
  return pickBestCode(candidates);
}

type CaptureCanvas = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
};

function createCaptureCanvas(): CaptureCanvas | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  let context: CanvasRenderingContext2D | null;
  try {
    context = canvas.getContext("2d", { willReadFrequently: true });
  } catch {
    context = canvas.getContext("2d");
  }
  if (!context) return null;
  return { canvas, context };
}

function displayAspectOf(video: HTMLVideoElement): number {
  const width = video.clientWidth;
  const height = video.clientHeight;
  return width > 0 && height > 0 ? width / height : 4 / 3;
}

async function detectZxing(
  read: ZxingReader,
  video: HTMLVideoElement,
  capture: CaptureCanvas,
  attempt: number,
): Promise<string | null> {
  const fullFrame = attempt > 0 && attempt % FULL_FRAME_EVERY === FULL_FRAME_EVERY - 1;
  const { videoWidth, videoHeight } = video;
  const crop = fullFrame
    ? { sx: 0, sy: 0, sw: videoWidth, sh: videoHeight }
    : reticleCrop(videoWidth, videoHeight, displayAspectOf(video));
  const scale = Math.min(1, MAX_SCAN_SIDE / Math.max(crop.sw, crop.sh));
  const width = Math.max(1, Math.round(crop.sw * scale));
  const height = Math.max(1, Math.round(crop.sh * scale));
  if (capture.canvas.width !== width) capture.canvas.width = width;
  if (capture.canvas.height !== height) capture.canvas.height = height;
  capture.context.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);
  const imageData = capture.context.getImageData(0, 0, width, height);
  const results = await read(imageData, READER_OPTIONS);
  const candidates = results.map((result) => {
    const [centerX, centerY] = centerOfResult(result, width, height);
    return {
      text: result.text ?? "",
      format: result.format ?? "",
      centerX,
      centerY,
    };
  });
  return pickBestCode(candidates);
}

export function cameraScanner(): Scanner {
  let generation = 0;
  let active: { stream: MediaStream; dispose(): void } | null = null;

  function disposeActive(): void {
    const current = active;
    active = null;
    current?.dispose();
  }

  return {
    async start(video, onCode) {
      const token = ++generation;
      disposeActive();

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        const error = new Error("Camera API is unavailable");
        error.name = "NotFoundError";
        throw error;
      }

      // Start the permission prompt immediately while the decoder downloads.
      const loadPromise = loadEngine();
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(TARGET_CONSTRAINTS);
      } catch (error) {
        loadPromise.catch(() => undefined);
        throw error;
      }
      if (token !== generation) {
        stopStream(stream);
        return;
      }

      let engine: ScanEngine;
      try {
        engine = await loadPromise;
      } catch (error) {
        stopStream(stream);
        if (token !== generation) return;
        throw scannerLoadError(error);
      }
      if (token !== generation) {
        stopStream(stream);
        return;
      }

      void applyCameraTuning(stream);
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      try {
        await video.play();
      } catch (error) {
        stopStream(stream);
        if (video.srcObject === stream) video.srcObject = null;
        if (token !== generation) return;
        throw error;
      }
      if (token !== generation) {
        stopStream(stream);
        if (video.srcObject === stream) video.srcObject = null;
        return;
      }

      const capture = engine.kind === "zxing" ? createCaptureCanvas() : null;
      if (engine.kind === "zxing" && !capture) {
        stopStream(stream);
        if (video.srcObject === stream) video.srcObject = null;
        throw new Error("Canvas is unavailable");
      }

      let rafId = 0;
      let timeoutId = 0;
      let disposed = false;
      let lastAttempt = 0;
      let attempt = 0;
      let errorCount = 0;
      let lastWarning = 0;

      const dispose = () => {
        if (disposed) return;
        disposed = true;
        if (rafId) cancelAnimationFrame(rafId);
        if (timeoutId) clearTimeout(timeoutId);
        rafId = 0;
        timeoutId = 0;
        stopStream(stream);
        if (video.srcObject === stream) {
          try {
            video.pause();
          } catch {
            // already paused
          }
          video.srcObject = null;
        }
        if (active?.stream === stream) active = null;
      };
      active = { stream, dispose };

      const schedule = () => {
        if (disposed) return;
        if (typeof requestAnimationFrame === "function") {
          rafId = requestAnimationFrame(tick);
        } else {
          timeoutId = window.setTimeout(tick, MIN_SCAN_INTERVAL_MS);
        }
      };

      const tick = () => {
        rafId = 0;
        timeoutId = 0;
        if (disposed) return;
        const now = performance.now();
        if (now - lastAttempt < MIN_SCAN_INTERVAL_MS) {
          schedule();
          return;
        }
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
          schedule();
          return;
        }
        lastAttempt = now;
        const currentAttempt = attempt;
        attempt += 1;
        const detection =
          engine.kind === "native"
            ? detectNative(engine.detector, video)
            : detectZxing(engine.read, video, capture!, currentAttempt);
        void detection
          .then((text) => {
            if (disposed) return;
            errorCount = 0;
            if (text) {
              onCode(text);
              if (!disposed) dispose();
              return;
            }
            schedule();
          })
          .catch((error: unknown) => {
            if (disposed) return;
            errorCount += 1;
            const currentTime = performance.now();
            if (errorCount <= 1 || currentTime - lastWarning > 2000) {
              console.warn("Scanner decode failed:", error);
              lastWarning = currentTime;
            }
            schedule();
          });
      };

      schedule();
    },
    stop() {
      generation += 1;
      disposeActive();
    },
    torchAvailable() {
      return active ? streamTorchAvailable(active.stream) : false;
    },
    async setTorch(on: boolean) {
      const session = active;
      if (!session) throw new Error("Camera is not running");
      await setStreamTorch(session.stream, on);
    },
  };
}

/** Second adapter on the same seam: drives the flow in tests without a camera. */
export class ScriptedScanner implements Scanner {
  private onCode: ((code: string) => void) | null = null;
  starts = 0;
  stops = 0;
  torchSupported = false;
  torchOn = false;
  torchCalls: boolean[] = [];

  async start(_video: HTMLVideoElement, onCode: (code: string) => void): Promise<void> {
    this.onCode = onCode;
    this.starts += 1;
  }

  stop(): void {
    this.onCode = null;
    this.stops += 1;
    this.torchOn = false;
  }

  torchAvailable(): boolean {
    return this.torchSupported;
  }

  async setTorch(on: boolean): Promise<void> {
    if (!this.torchSupported) throw new Error("Torch is not supported");
    this.torchOn = on;
    this.torchCalls.push(on);
  }

  emit(code: string): void {
    this.onCode?.(code);
  }
}
