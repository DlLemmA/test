// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createScanAudio } from "./scanAudio";

class FakeParam {
  values: number[] = [];
  setValueAtTime(value: number): void {
    this.values.push(value);
  }
  exponentialRampToValueAtTime(): void {}
}

class FakeOscillator {
  type = "sine";
  frequency = new FakeParam();
  connect(): FakeOscillator {
    return this;
  }
  start(): void {}
  stop(): void {}
}

class FakeGain {
  gain = new FakeParam();
  connect(): FakeGain {
    return this;
  }
}

class FakeAudioContext {
  state: AudioContextState = "running";
  currentTime = 0;
  destination = {};
  oscillators: FakeOscillator[] = [];
  resumes = 0;
  closes = 0;

  createOscillator(): FakeOscillator {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createGain(): FakeGain {
    return new FakeGain();
  }
  resume(): Promise<void> {
    this.resumes += 1;
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.closes += 1;
    this.state = "closed";
    return Promise.resolve();
  }
}

function fakeContext(): { context: FakeAudioContext; factory: () => AudioContext } {
  const context = new FakeAudioContext();
  return { context, factory: () => context as unknown as AudioContext };
}

describe("scan audio", () => {
  it("stays silent until a user gesture primes the context", () => {
    const { context, factory } = fakeContext();
    const createContext = vi.fn<() => AudioContext>(factory);
    const audio = createScanAudio(createContext);

    audio.play(true);
    expect(createContext).not.toHaveBeenCalled();
    expect(context.oscillators).toHaveLength(0);

    audio.prime();
    audio.prime();
    expect(createContext).toHaveBeenCalledOnce();

    audio.play(true);
    expect(context.oscillators).toHaveLength(1);
  });

  it("plays a high tone for a found track and a low tone for an unknown one", () => {
    const { context, factory } = fakeContext();
    const audio = createScanAudio(factory);
    audio.prime();

    audio.play(true);
    audio.play(false);

    expect(context.oscillators.map((oscillator) => oscillator.frequency.values[0])).toEqual([
      880, 220,
    ]);
  });

  it("does not throw when the browser has no audio support", () => {
    const audio = createScanAudio(() => null);
    audio.prime();
    expect(() => audio.play(false)).not.toThrow();
  });

  it("does not throw when the browser refuses to create a context", () => {
    const audio = createScanAudio(() => {
      throw new Error("not supported");
    });
    expect(() => audio.prime()).not.toThrow();
    expect(() => audio.play(true)).not.toThrow();
  });

  it("closes the context on teardown", () => {
    const { context, factory } = fakeContext();
    const audio = createScanAudio(factory);
    audio.prime();
    audio.close();

    expect(context.closes).toBe(1);
    audio.play(true);
    expect(context.oscillators).toHaveLength(0);
  });
});
