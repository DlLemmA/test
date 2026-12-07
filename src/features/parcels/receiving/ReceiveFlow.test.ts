// @vitest-environment jsdom
import { nextTick } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import { mountReceiveFlow, type ReceiveFlowStore } from "./ReceiveFlow";
import { ScriptedScanner } from "./adapters/scanner";

const CREATED_AT = "2026-01-01T00:00:00.000Z";
const customers = [Customer.fromPersistence({ id: 2, name: "Катя", isSelf: false })];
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

function fixture(items: ParcelItem[]) {
  let current = items;
  const saveWeights = vi.fn<(itemId: number, weightsG: number[]) => Promise<ParcelItem>>(
    async (itemId, weightsG) => {
      current = current.map((entry) => (entry.id === itemId ? entry.update({ weightsG }) : entry));
      return current.find((entry) => entry.id === itemId)!;
    },
  );
  const store: ReceiveFlowStore = {
    async load() {
      return { parcel, items: current, customers };
    },
    saveWeights,
    async markLost(itemId) {
      return current.find((entry) => entry.id === itemId)!;
    },
    async restoreItem(itemId) {
      return current.find((entry) => entry.id === itemId)!;
    },
    async finishItem(itemId) {
      return current.find((entry) => entry.id === itemId)!;
    },
  };
  return { store, saveWeights, onComplete: vi.fn<() => void>(() => {}) };
}

async function click(id: string): Promise<void> {
  document.querySelector<HTMLButtonElement>(`#${id}`)!.click();
  await nextTick();
}

async function submit(id: string): Promise<void> {
  document
    .querySelector<HTMLFormElement>(`#${id}`)!
    .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await nextTick();
}

function showModal(this: HTMLDialogElement): void {
  this.open = true;
}

function close(this: HTMLDialogElement): void {
  this.open = false;
  this.dispatchEvent(new Event("close"));
}

beforeEach(() => {
  document.body.innerHTML = "";
  HTMLDialogElement.prototype.showModal = showModal;
  HTMLDialogElement.prototype.close = close;
});

describe("receiving dialog shell", () => {
  it("renders the start screen and enters the manual list", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    await mountReceiveFlow(1, { ...f, scanner: new ScriptedScanner() });

    expect(document.querySelector("#receiveFlow")).not.toBeNull();
    expect(document.querySelector("#rfStart")).not.toBeNull();
    expect(document.querySelector("#rfHeaderDone")!.textContent).toContain("Завершить");
    const camera = document.querySelector<HTMLElement>(".rf-camera")!;
    expect(camera.style.display).toBe("none");
    await click("rfManualStart");
    expect(camera.style.display).toBe("none");

    document.querySelector<HTMLInputElement>('[data-weight-key="20:0"]')!.value = "150";
    await submit("rfManualForm");
    expect(f.saveWeights).toHaveBeenCalledWith(20, [150]);
  });

  it("shows the camera only while scanning", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    await mountReceiveFlow(1, { ...f, scanner: new ScriptedScanner() });

    const camera = document.querySelector<HTMLElement>(".rf-camera")!;
    expect(camera.style.display).toBe("none");

    await click("rfStart");
    expect(camera.style.display).toBe("");

    document.querySelector<HTMLInputElement>("#rfCodeInput")!.value = "TRACK-1";
    await submit("rfScanForm");
    expect(camera.style.display).toBe("none");
  });

  it("focuses the weight field after a scan and keeps the typed draft", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    await mountReceiveFlow(1, { ...f, scanner: new ScriptedScanner() });

    await click("rfStart");
    document.querySelector<HTMLInputElement>("#rfCodeInput")!.value = "TRACK-1";
    await submit("rfScanForm");

    const weight = document.querySelector<HTMLInputElement>("#rfWeight")!;
    const error = document.querySelector<HTMLParagraphElement>("#rfWeightError")!;
    await vi.waitFor(() => expect(document.activeElement).toBe(weight));

    weight.value = "-1";
    weight.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    await submit("rfWeightForm");
    expect(weight.value).toBe("-1");
    expect(error.hidden).toBe(false);

    weight.value = "150";
    weight.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(weight.value).toBe("150");
    expect(error.hidden).toBe(true);

    await submit("rfWeightForm");
    await vi.waitFor(() => expect(f.saveWeights).toHaveBeenCalledWith(20, [150]));
  });

  it("focuses the weight field on start and prefills the scanned ticket", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    await mountReceiveFlow(1, { ...f, scanner: new ScriptedScanner() });

    await click("rfStart");
    const scanWeight = document.querySelector<HTMLInputElement>("#rfScanWeight")!;
    await vi.waitFor(() => expect(document.activeElement).toBe(scanWeight));

    scanWeight.value = "250";
    scanWeight.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    document.querySelector<HTMLInputElement>("#rfCodeInput")!.value = "TRACK-1";
    await submit("rfScanForm");

    const weight = document.querySelector<HTMLInputElement>("#rfWeight")!;
    await vi.waitFor(() => expect(weight.value).toBe("250"));
    expect(scanWeight.parentElement!.classList.contains("rf-prescan--parked")).toBe(true);
    expect(f.saveWeights).not.toHaveBeenCalled();

    await submit("rfWeightForm");
    await vi.waitFor(() => expect(f.saveWeights).toHaveBeenCalledWith(20, [250]));
  });

  it("keeps a weight typed while scanning until a track is found", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    await mountReceiveFlow(1, { ...f, scanner: new ScriptedScanner() });

    await click("rfStart");
    const scanWeight = document.querySelector<HTMLInputElement>("#rfScanWeight")!;
    scanWeight.value = "250";
    scanWeight.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector<HTMLInputElement>("#rfCodeInput")!.value = "NOPE";
    await submit("rfScanForm");
    await nextTick();

    expect(f.saveWeights).not.toHaveBeenCalled();

    await click("rfUnknownRetry");
    const retryWeight = document.querySelector<HTMLInputElement>("#rfScanWeight")!;
    await vi.waitFor(() => expect(document.activeElement).toBe(retryWeight));
    expect(retryWeight.value).toBe("250");

    document.querySelector<HTMLInputElement>("#rfCodeInput")!.value = "TRACK-1";
    await submit("rfScanForm");

    const weight = document.querySelector<HTMLInputElement>("#rfWeight")!;
    await vi.waitFor(() => expect(weight.value).toBe("250"));
    await submit("rfWeightForm");
    await vi.waitFor(() => expect(f.saveWeights).toHaveBeenCalledWith(20, [250]));
  });

  it("applies a weight typed while scanning only after an explicit choice", async () => {
    const f = fixture([item(20, ["SAME"]), item(21, ["SAME"])]);
    await mountReceiveFlow(1, { ...f, scanner: new ScriptedScanner() });

    await click("rfStart");
    const scanWeight = document.querySelector<HTMLInputElement>("#rfScanWeight")!;
    scanWeight.value = "250";
    scanWeight.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector<HTMLInputElement>("#rfCodeInput")!.value = "SAME";
    await submit("rfScanForm");

    // No track is chosen yet, so nothing is written.
    expect(document.querySelector("#rfWeight")).toBeNull();
    expect(f.saveWeights).not.toHaveBeenCalled();

    document.querySelector<HTMLButtonElement>('[data-choose="21:0"]')!.click();
    await nextTick();
    const weight = document.querySelector<HTMLInputElement>("#rfWeight")!;
    await vi.waitFor(() => expect(weight.value).toBe("250"));
    await submit("rfWeightForm");
    await vi.waitFor(() => expect(f.saveWeights).toHaveBeenCalledWith(21, [250]));
    expect(f.saveWeights).not.toHaveBeenCalledWith(20, [250]);
  });

  it("focuses the weight field synchronously on the start tap", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    await mountReceiveFlow(1, { ...f, scanner: new ScriptedScanner() });

    expect(document.querySelector("#rfStartWeight")).toBeNull();
    expect(document.querySelector("#rfWeightPrime")).toBeNull();
    const scanWeight = document.querySelector<HTMLInputElement>("#rfScanWeight")!;

    document.querySelector<HTMLButtonElement>("#rfStart")!.click();
    expect(document.activeElement).toBe(scanWeight);

    await nextTick();
    expect(document.activeElement).toBe(scanWeight);
  });

  it("keeps unfilled items above processed ones in the manual list", async () => {
    const f = fixture([item(20, ["DONE-1"]), item(21, ["OPEN-1"])]);
    await mountReceiveFlow(1, { ...f, scanner: new ScriptedScanner() });

    await click("rfManualStart");
    document.querySelector<HTMLInputElement>('[data-weight-key="20:0"]')!.value = "150";
    await submit("rfManualForm");
    await vi.waitFor(() => expect(f.saveWeights).toHaveBeenCalledWith(20, [150]));
    await nextTick();

    const ids = Array.from(document.querySelectorAll(".rf-manual-item")).map(
      (row) => (row as HTMLElement).dataset.itemId,
    );
    expect(ids).toEqual(["21", "20"]);
  });
});
