// ============================================
// Scan tones. The browser only lets audio start inside a user gesture, so the
// view primes the context on the first tap; every scan result then plays a
// short tone without allocating anything new.
// ============================================

export type ScanAudio = {
  prime(): void;
  play(found: boolean): void;
  close(): void;
};

export type AudioContextFactory = () => AudioContext | null;

const FOUND_HZ = 880;
const UNKNOWN_HZ = 220;

function browserAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioContextCtor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  try {
    return new AudioContextCtor();
  } catch {
    return null;
  }
}

export function createScanAudio(
  createContext: AudioContextFactory = browserAudioContext,
): ScanAudio {
  let context: AudioContext | null = null;
  let primed = false;

  function prime(): void {
    if (primed) return;
    primed = true;
    try {
      context = createContext();
    } catch {
      context = null;
    }
    if (context?.state === "suspended") void context.resume();
  }

  function play(found: boolean): void {
    if (!context || context.state !== "running") return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(found ? FOUND_HZ : UNKNOWN_HZ, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.13);
  }

  function close(): void {
    if (context && context.state !== "closed") void context.close();
    context = null;
  }

  return { prime, play, close };
}
