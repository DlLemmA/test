import { describe, expect, it, vi } from "vitest";
import type { Toast } from "@/core/state";
import { Parcel } from "@/features/parcels/kernel/domain/Parcel";
import {
  createParcelExport,
  type ParcelExportDelivery,
  type ParcelExportPhase,
  type PreparedParcelExport,
} from "./ParcelExport";

const CREATED_AT = "2026-11-23T00:00:00.000Z";
const FILE = { name: "посылка.xlsx" } as File;
const EXPORT_ERROR = "Не удалось подготовить Excel. Попробуйте ещё раз.";

function parcel(): Parcel {
  return Parcel.fromPersistence({
    id: 7,
    status: "done",
    boxWeightG: 300,
    shippingCostBYN: 30,
    createdAt: CREATED_AT,
  });
}

function delivery(overrides: Partial<ParcelExportDelivery> = {}): ParcelExportDelivery {
  return {
    canShare: vi.fn<() => boolean>(() => false),
    prepare: vi.fn<(target: Parcel) => Promise<PreparedParcelExport>>(async (target) => ({
      file: FILE,
      parcel: target,
    })),
    share: vi.fn<() => Promise<void>>(async () => undefined),
    download: vi.fn<(file: File) => void>(),
    isDismissed: vi.fn<(error: unknown) => boolean>(() => false),
    ...overrides,
  } satisfies ParcelExportDelivery;
}

function setup(mock: ParcelExportDelivery = delivery()) {
  const notify = vi.fn<(toast: Omit<Toast, "id">) => void>();
  const logError = vi.fn<(error: unknown) => void>();
  const module = createParcelExport({ delivery: mock, notify, logError });
  return { module, notify, logError };
}

describe("parcel export lifecycle", () => {
  it("publishes one status through every phase", async () => {
    const target = parcel();
    const phases: ParcelExportPhase[] = [];
    let module!: ReturnType<typeof createParcelExport>;
    const mock = delivery({
      canShare: () => {
        phases.push(module.status.phase);
        return true;
      },
      prepare: async (current) => {
        phases.push(module.status.phase);
        return { file: FILE, parcel: current };
      },
      share: async () => {
        phases.push(module.status.phase);
      },
    });
    module = setup(mock).module;

    expect(module.viewFor(target.id)).toEqual({
      busy: false,
      label: "Экспорт в Excel",
      error: "",
    });
    await module.start(target);

    expect(phases).toEqual(["idle", "preparing", "sharing"]);
    expect(module.status.phase).toBe("idle");
    expect(module.viewFor(target.id)).toEqual({
      busy: false,
      label: "Экспорт в Excel",
      error: "",
    });
  });

  it("shows the download label while delivering a file without a share sheet", async () => {
    const target = parcel();
    const labels: string[] = [];
    let module!: ReturnType<typeof createParcelExport>;
    const mock = delivery({
      prepare: async (current) => {
        labels.push(module.viewFor(current.id).label);
        return { file: FILE, parcel: current };
      },
      download: () => {
        labels.push(module.viewFor(target.id).label);
      },
    });
    module = setup(mock).module;

    await module.start(target);

    expect(labels).toEqual(["Готовим Excel…", "Скачиваем…"]);
    expect(mock.share).not.toHaveBeenCalled();
  });

  it("treats a dismissed share sheet as a silent, non-error finish", async () => {
    const dismissed = new DOMException("dismissed", "AbortError");
    const mock = delivery({
      canShare: () => true,
      share: async () => {
        throw dismissed;
      },
      isDismissed: (error) => error === dismissed,
    });
    const { module, notify } = setup(mock);

    await module.start(parcel());

    expect(mock.download).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
    expect(module.status.error).toBe("");
  });

  it("falls back to a download when sharing fails for another reason", async () => {
    const mock = delivery({
      canShare: () => true,
      share: async () => {
        throw new Error("network");
      },
    });
    const { module, notify } = setup(mock);

    await module.start(parcel());

    expect(mock.download).toHaveBeenCalledWith(FILE);
    expect(notify).toHaveBeenCalledWith({
      message: "Не удалось открыть отправку — файл скачан",
      type: "warn",
    });
    expect(module.status.error).toBe("");
  });

  it("records a preparation failure with a retry action", async () => {
    const failure = new Error("нет доступа");
    const mock = delivery({
      prepare: async () => {
        throw failure;
      },
    });
    const target = parcel();
    const { module, notify, logError } = setup(mock);

    await module.start(target);

    expect(module.viewFor(target.id)).toEqual({
      busy: false,
      label: "Экспорт в Excel",
      error: EXPORT_ERROR,
    });
    expect(notify).toHaveBeenCalledWith({
      message: EXPORT_ERROR,
      type: "error",
      action: { label: "Повторить", onClick: expect.any(Function) },
    });
    expect(logError).toHaveBeenCalledWith(failure);
  });

  it("ignores a second start while an export is running", async () => {
    const target = parcel();
    let finish!: (prepared: PreparedParcelExport) => void;
    const prepare = vi.fn<() => Promise<PreparedParcelExport>>(
      () =>
        new Promise<PreparedParcelExport>((resolve) => {
          finish = resolve;
        }),
    );
    const { module } = setup(delivery({ prepare }));

    const first = module.start(target);
    await module.start(parcel());
    expect(prepare).toHaveBeenCalledTimes(1);

    finish({ file: FILE, parcel: target });
    await first;
    expect(module.status.phase).toBe("idle");
  });
});
