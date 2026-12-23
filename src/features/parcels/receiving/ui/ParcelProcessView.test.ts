// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import { ScriptedScanner } from "../adapters/scanner";
import type { ReceivingStore } from "../useReceivingFlow";
import ParcelProcessView from "./ParcelProcessView.vue";

const flowModules = vi.hoisted(() => ({
  scanner: null as unknown,
  store: null as unknown,
}));

vi.mock("../ProcessFlow", () => ({
  processFlowScanner: () => flowModules.scanner,
  get processFlowStore() {
    return flowModules.store;
  },
}));

class FailingScanner extends ScriptedScanner {
  override async start(): Promise<void> {
    const error = new Error("denied");
    error.name = "NotAllowedError";
    throw error;
  }
}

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
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = "running";
  currentTime = 0;
  destination = {};
  oscillators: FakeOscillator[] = [];

  constructor() {
    FakeAudioContext.instances.push(this);
  }
  createOscillator(): FakeOscillator {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createGain(): FakeGain {
    return new FakeGain();
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.state = "closed";
    return Promise.resolve();
  }
}

const CREATED_AT = "2026-01-01T00:00:00.000Z";
const customers = [Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false })];
const parcel = Parcel.fromPersistence({
  id: 1,
  status: "received",
  createdAt: CREATED_AT,
  boxWeightG: 600,
  shippingCostBYN: 12,
});

function item(id: number, tracks: string[]): ParcelItem {
  return ParcelItem.fromPersistence({
    id,
    parcelId: 1,
    name: `Товар ${id}`,
    priceCNY: 10,
    priceBYN: 1.3,
    quantity: 1,
    unit: "pcs",
    customerId: 2,
    trackNumbers: JSON.stringify(tracks),
    weightsG: "[]",
    status: "ordered",
    createdAt: CREATED_AT,
  });
}

function storeFor(items: ParcelItem[]): ReceivingStore {
  let current = items;
  return {
    async load() {
      return { parcel, items: current, customers };
    },
    async saveWeights(itemId, weightsG) {
      current = current.map((entry) => (entry.id === itemId ? entry.update({ weightsG }) : entry));
      return current.find((entry) => entry.id === itemId)!;
    },
    async saveLostTracks(itemId, lostTracks) {
      current = current.map((entry) =>
        entry.id === itemId ? entry.update({ lostTracks }) : entry,
      );
      return current.find((entry) => entry.id === itemId)!;
    },
  };
}

async function mountView(scanner: ScriptedScanner, items = [item(20, ["TRACK-1"])]) {
  flowModules.scanner = scanner;
  flowModules.store = storeFor(items);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/parcel/:parcelId/process", name: "process", component: ParcelProcessView },
      { path: "/parcel/:parcelId", name: "parcel", component: { render: () => null } },
    ],
  });
  await router.push("/parcel/1/process");
  await router.isReady();

  const wrapper = mount(ParcelProcessView, { global: { plugins: [router] } });
  await flushPromises();
  await nextTick();
  await flushPromises();
  return wrapper;
}

function lastOscillatorHz(): number | undefined {
  const context = FakeAudioContext.instances.at(-1);
  return context?.oscillators.at(-1)?.frequency.values[0];
}

beforeEach(() => {
  FakeAudioContext.instances = [];
  vi.stubGlobal("AudioContext", FakeAudioContext);
});

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn<Element["scrollIntoView"]>();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parcel process camera", () => {
  it("renders the inline camera with reticle, hint and a start/stop toggle", async () => {
    const scanner = new ScriptedScanner();
    const wrapper = await mountView(scanner);
    await vi.waitFor(() => expect(scanner.starts).toBe(1));

    expect(wrapper.find("#processCamera").attributes("style") ?? "").not.toContain("display: none");
    expect(wrapper.find("#processVideo").exists()).toBe(true);
    expect(wrapper.find("#processReticle").exists()).toBe(true);
    expect(wrapper.find("#processHint").text()).toBe("Наведите камеру на штрихкод");
    expect(wrapper.find("#processToggleCamera").text()).toContain("Остановить камеру");

    await wrapper.find("#processToggleCamera").trigger("click");

    expect(scanner.stops).toBeGreaterThan(0);
    expect(wrapper.find("#processToggleCamera").text()).toContain("Включить камеру");
    expect(wrapper.find("#processHint").text()).toBe("Камера выключена");
    expect(wrapper.find("#processCamera").attributes("style") ?? "").not.toContain("display: none");
    wrapper.unmount();
  });

  it("shows the torch toggle only when supported and flips its pressed state", async () => {
    const scanner = new ScriptedScanner();
    scanner.torchSupported = true;
    const wrapper = await mountView(scanner);
    await vi.waitFor(() => expect(scanner.starts).toBe(1));
    await vi.waitFor(() => expect(wrapper.find("#processTorch").exists()).toBe(true));

    expect(wrapper.find("#processTorch").attributes("aria-pressed")).toBe("false");
    await wrapper.find("#processTorch").trigger("click");
    await flushPromises();

    expect(scanner.torchOn).toBe(true);
    expect(wrapper.find("#processTorch").attributes("aria-pressed")).toBe("true");
    wrapper.unmount();
  });

  it("opens the weight ticket for a known track and shows found feedback", async () => {
    const scanner = new ScriptedScanner();
    const wrapper = await mountView(scanner);
    await vi.waitFor(() => expect(scanner.starts).toBe(1));

    await wrapper.trigger("pointerdown");
    scanner.emit("TRACK-1");
    await nextTick();

    expect(wrapper.find(".process-ticket").exists()).toBe(true);
    expect(wrapper.find(".process-code").text()).toBe("TRACK-1");
    expect(wrapper.find("#processCamera").attributes("style")).toContain("display: none");
    expect(wrapper.find("#processLastCode").text()).toBe("TRACK-1");
    expect(wrapper.find("#processFlash").classes()).toContain("is-found");
    expect(lastOscillatorHz()).toBe(880);
    wrapper.unmount();
  });

  it("restarts the camera when the next track is ready", async () => {
    const scanner = new ScriptedScanner();
    const wrapper = await mountView(scanner, [item(20, ["TRACK-1"]), item(21, ["TRACK-2"])]);
    await vi.waitFor(() => expect(scanner.starts).toBe(1));

    scanner.emit("TRACK-1");
    await nextTick();
    await wrapper.find("#processWeight").setValue("120");
    await wrapper.find("#processWeightForm").trigger("submit");
    await flushPromises();

    await vi.waitFor(() => expect(scanner.starts).toBe(2));
    expect(wrapper.find(".process-ticket").exists()).toBe(false);
    expect(wrapper.find("#processCamera").attributes("style") ?? "").not.toContain("display: none");
    wrapper.unmount();
  });

  it("shows an ephemeral not-found notice and unknown feedback for an unknown track", async () => {
    const scanner = new ScriptedScanner();
    const wrapper = await mountView(scanner);
    await vi.waitFor(() => expect(scanner.starts).toBe(1));

    await wrapper.trigger("pointerdown");
    scanner.emit("MISSING");
    await nextTick();

    expect(wrapper.find(".process-step").text()).toContain("Трек не найден");
    const notice = wrapper.find(".process-notice");
    expect(notice.exists()).toBe(true);
    expect(notice.text()).toContain("MISSING");
    expect(notice.attributes("data-type")).toBe("warn");
    expect(wrapper.find("#processFlash").classes()).toContain("is-unknown");
    expect(lastOscillatorHz()).toBe(220);
    wrapper.unmount();
  });

  it("surfaces a recoverable camera error and keeps manual entry usable", async () => {
    const scanner = new FailingScanner();
    const wrapper = await mountView(scanner);
    await vi.waitFor(() => expect(wrapper.find(".inline-error").exists()).toBe(true));

    expect(wrapper.find(".inline-error").text()).toContain("запрещён");
    expect(wrapper.find("#processToggleCamera").text()).toContain("Включить камеру");
    expect(wrapper.find("#processHint").text()).toBe("Камера недоступна");
    expect(wrapper.find("#processCamera").classes()).toContain("is-unavailable");

    const input = wrapper.find<HTMLInputElement>("#processTrack");
    expect(input.exists()).toBe(true);
    await input.setValue("TRACK-1");
    await wrapper.find(".track-combobox").trigger("submit");
    await nextTick();

    expect(wrapper.find(".process-ticket").exists()).toBe(true);
    expect(wrapper.find(".process-code").text()).toBe("TRACK-1");
    wrapper.unmount();
  });

  it("opens a shared track directly and explains the split without item tabs", async () => {
    const scanner = new ScriptedScanner();
    const wrapper = await mountView(scanner, [item(20, ["SAME"]), item(21, ["SAME"])]);
    await vi.waitFor(() => expect(scanner.starts).toBe(1));

    scanner.emit("SAME");
    await nextTick();

    expect(wrapper.find(".process-ticket").exists()).toBe(true);
    expect(wrapper.find(".process-step").exists()).toBe(false);
    expect(wrapper.find(".process-code").text()).toBe("SAME");
    expect(wrapper.text()).toContain("Товар 20");
    expect(wrapper.text()).toContain("Товар 21");
    expect(wrapper.text()).toContain("Вес разделится на 2 товара");
    expect(wrapper.text()).not.toContain("Трек 1 из");
    expect(wrapper.find(".process-siblings").exists()).toBe(false);
    expect(wrapper.find("#processNextSibling").exists()).toBe(false);
    expect(wrapper.findAll(".process-items .process-item")).toHaveLength(2);
    expect(wrapper.find(".process-ticket .process-lost").exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Потерян");
    expect(wrapper.findAll(".process-share__input")).toHaveLength(2);

    await wrapper.find("#processWeight").setValue("101");
    const shares = wrapper.findAll<HTMLInputElement>(".process-share__input");
    expect(shares.map((input) => input.element.value)).toEqual(["51", "50"]);

    await shares[0]!.setValue("60");
    expect((wrapper.find("#processWeight").element as HTMLInputElement).value).toBe("110");

    await wrapper.find("#processWeightForm").trigger("submit");
    await flushPromises();

    expect(wrapper.find(".process-ticket").exists()).toBe(false);
    expect(wrapper.find(".process-done").exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Следующий трек");
    wrapper.unmount();
  });

  it("returns to the scanner after saving instead of walking sibling tracks", async () => {
    const scanner = new ScriptedScanner();
    const wrapper = await mountView(scanner, [item(20, ["TRACK-1", "TRACK-2"])]);
    await vi.waitFor(() => expect(scanner.starts).toBe(1));

    scanner.emit("TRACK-1");
    await nextTick();

    expect(wrapper.find(".process-ticket").exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Трек 1 из 2");
    expect(wrapper.text()).not.toContain("Следующий трек");
    expect(wrapper.find("#processNextSibling").exists()).toBe(false);

    await wrapper.find("#processWeight").setValue("100");
    await wrapper.find("#processWeightForm").trigger("submit");
    await flushPromises();

    expect(wrapper.find(".process-ticket").exists()).toBe(false);
    expect(wrapper.find(".process-code").exists()).toBe(false);
    expect(wrapper.text()).toContain("Осталось 1 трек");
    await vi.waitFor(() => expect(scanner.starts).toBe(2));
    expect(wrapper.find("#processCamera").attributes("style") ?? "").not.toContain("display: none");
    wrapper.unmount();
  });

  it("marks an unscanned track lost from the pre-scan list, never from a ticket", async () => {
    const scanner = new ScriptedScanner();
    const wrapper = await mountView(scanner, [item(20, ["TRACK-1"]), item(21, ["TRACK-2"])]);
    await vi.waitFor(() => expect(scanner.starts).toBe(1));

    expect(wrapper.find(".process-missing__body").exists()).toBe(false);
    expect(wrapper.text()).toContain("Трека нет в посылке?");
    await wrapper.find(".process-missing__toggle").trigger("click");
    await nextTick();
    expect(wrapper.text()).toContain("Скрыть потерянные треки");

    const initialRows = wrapper.findAll(".process-missing .process-item");
    expect(initialRows).toHaveLength(2);
    expect(initialRows[0]!.text()).toContain("TRACK-1");
    expect(initialRows[1]!.text()).toContain("TRACK-2");

    scanner.emit("TRACK-1");
    await nextTick();
    expect(wrapper.find(".process-ticket .process-lost").exists()).toBe(false);
    await wrapper.find("#processWeight").setValue("100");
    await wrapper.find("#processWeightForm").trigger("submit");
    await flushPromises();

    const rows = wrapper.findAll(".process-missing .process-item");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.text()).toContain("TRACK-2");
    expect(rows[0]!.text()).toContain("Товар 21");
    expect(rows[0]!.text()).not.toContain("TRACK-1");

    await rows[0]!.find(".process-lost input").setValue(true);
    await flushPromises();

    expect(wrapper.find(".process-done").exists()).toBe(true);
    wrapper.unmount();
  });
});
