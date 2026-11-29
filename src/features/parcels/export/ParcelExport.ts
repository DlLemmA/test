// ============================================
// Parcel export — one lifecycle for preparing and delivering a statement file.
// Browser/SheetJS mechanics live behind ParcelExportDelivery; screens only read
// the observable status, so phase copy never leaks into a detail controller.
// ============================================

import { reactive, readonly } from "vue";
import type { Toast } from "@/core/state";
import type { Parcel } from "@/features/parcels/kernel/domain";

export type ParcelExportPhase = "idle" | "preparing" | "sharing" | "downloading";

export interface ParcelExportStatus {
  phase: ParcelExportPhase;
  parcelId: number | null;
  error: string;
}

export interface ParcelExportView {
  readonly busy: boolean;
  readonly label: string;
  readonly error: string;
}

export interface PreparedParcelExport {
  file: File;
  parcel: Parcel;
}

/** The only side-effecting seam: files, the share sheet and plain downloads. */
export interface ParcelExportDelivery {
  canShare(): boolean;
  prepare(parcel: Parcel): Promise<PreparedParcelExport>;
  share(file: File, parcel: Parcel): Promise<void>;
  download(file: File): void;
  isDismissed(error: unknown): boolean;
}

export interface ParcelExportDeps {
  delivery: ParcelExportDelivery;
  notify(toast: Omit<Toast, "id">): void;
  logError(error: unknown): void;
}

const EXPORT_LABELS: Record<ParcelExportPhase, string> = {
  idle: "Экспорт в Excel",
  preparing: "Готовим Excel…",
  sharing: "Отправляем файл…",
  downloading: "Скачиваем…",
};

const EXPORT_ERROR = "Не удалось подготовить Excel. Попробуйте ещё раз.";

/** The one place that turns a phase into the copy consumed by every screen. */
export function parcelExportView(
  status: ParcelExportStatus,
  parcelId: number | null,
): ParcelExportView {
  if (parcelId === null || status.parcelId !== parcelId) {
    return { busy: false, label: EXPORT_LABELS.idle, error: "" };
  }
  return {
    busy: status.phase !== "idle",
    label: EXPORT_LABELS[status.phase],
    error: status.error,
  };
}

export function createParcelExport(deps: ParcelExportDeps) {
  const state = reactive<ParcelExportStatus>({ phase: "idle", parcelId: null, error: "" });

  function viewFor(parcelId: number | null): ParcelExportView {
    return parcelExportView(state, parcelId);
  }

  async function start(parcel: Parcel): Promise<void> {
    if (state.phase !== "idle") return;
    // Ask inside the click gesture, before any await can consume activation.
    const shareFiles = deps.delivery.canShare();
    state.parcelId = parcel.id;
    state.phase = "preparing";
    state.error = "";

    try {
      const prepared = await deps.delivery.prepare(parcel);
      if (shareFiles) {
        state.phase = "sharing";
        try {
          await deps.delivery.share(prepared.file, prepared.parcel);
          deps.notify({ message: "Файл отправлен", type: "success" });
        } catch (error) {
          if (deps.delivery.isDismissed(error)) return;
          state.phase = "downloading";
          deps.delivery.download(prepared.file);
          deps.notify({
            message: "Не удалось открыть отправку — файл скачан",
            type: "warn",
          });
        }
        return;
      }

      state.phase = "downloading";
      deps.delivery.download(prepared.file);
      deps.notify({ message: "Файл скачан", type: "success" });
    } catch (error) {
      state.error = EXPORT_ERROR;
      deps.notify({
        message: EXPORT_ERROR,
        type: "error",
        action: { label: "Повторить", onClick: () => void start(parcel) },
      });
      deps.logError(error);
    } finally {
      state.phase = "idle";
    }
  }

  return { status: readonly(state), viewFor, start };
}
