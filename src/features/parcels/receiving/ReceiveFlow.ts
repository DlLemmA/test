// ============================================
// Receiving entry points — the routed view uses receiveFlowStore and
// receiveFlowScanner. mountReceiveFlow mounts the dialog shell directly for
// tests. Flow state and rendering live in useReceivingFlow and ui/.
// ============================================

import { createApp, nextTick, type App } from "vue";
import { customerRepository } from "@/features/customers/kernel/infrastructure";
import { parcelItemRepository, parcelRepository } from "@/features/parcels/kernel/infrastructure";
import { parcelCommands } from "@/features/shared/wiring";
import type { ReceivingStore } from "./useReceivingFlow";
import { cameraScanner, type Scanner } from "./adapters/scanner";
import ReceiveFlowDialog from "./ui/ReceiveFlowDialog.vue";

export type ReceiveFlowStore = ReceivingStore;

export interface ReceiveFlowDeps {
  store: ReceiveFlowStore;
  scanner: Scanner;
  onComplete: () => void;
}

export const receiveFlowStore: ReceiveFlowStore = {
  async load(parcelId) {
    const [parcel, items, customers] = await Promise.all([
      parcelRepository.findById(parcelId),
      parcelItemRepository.findByParcelId(parcelId),
      customerRepository.findAll(),
    ]);
    if (!parcel) throw new Error("Посылка не найдена");
    return { parcel, items, customers };
  },
  async saveWeights(itemId, weightsG) {
    return parcelCommands.updateItem(itemId, { weightsG });
  },
  async markLost(itemId) {
    return parcelCommands.updateItem(itemId, { status: "lost" });
  },
  async restoreItem(itemId) {
    const item = await parcelItemRepository.findById(itemId);
    if (!item) throw new Error("Товар не найден");
    const parcel = await parcelRepository.findById(item.parcelId);
    const status = parcel?.status === "shipped" ? "shipped" : "received";
    return parcelCommands.updateItem(itemId, { status });
  },
  async finishItem(itemId) {
    return parcelCommands.updateItem(itemId, { status: "received" });
  },
};

export function receiveFlowScanner(): Scanner {
  return cameraScanner();
}

/** Mount the dialog with any Store/Scanner pair — no camera needed in tests. */
export async function mountReceiveFlow(parcelId: number, deps: ReceiveFlowDeps): Promise<void> {
  document
    .querySelectorAll<HTMLElement>("[data-receive-flow-host]")
    .forEach((host) => host.remove());

  const host = document.createElement("div");
  host.dataset.receiveFlowHost = "";
  document.body.appendChild(host);

  let app: App;
  const onClosed = () => {
    app.unmount();
    host.remove();
  };
  app = createApp(ReceiveFlowDialog, {
    parcelId,
    store: deps.store,
    scanner: deps.scanner,
    onComplete: deps.onComplete,
    onClosed,
  });
  const vm = app.mount(host) as unknown as { ready: Promise<void> };
  await vm.ready;
  await nextTick();
}
