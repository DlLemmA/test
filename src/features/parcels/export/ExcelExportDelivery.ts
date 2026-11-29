// ============================================
// Browser/SheetJS delivery adapter — the only export file that knows about
// File, the share sheet and downloads. ParcelExport owns the lifecycle.
// ============================================

import type { Parcel } from "@/features/parcels/kernel/domain";
import { formatDateNumeric } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import {
  autoColumnWidths,
  buildParcelExportRows,
  PARCEL_EXPORT_SHEET,
} from "@/features/statements/excel/ParcelExportRows";
import type { ParcelStatement } from "@/features/statements/domain/Statement";
import { getParcelStatement } from "@/features/statements/service";
import type { ParcelExportDelivery, PreparedParcelExport } from "./ParcelExport";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function parcelExportFileName(createdAt: string, today = new Date()): string {
  const parcelDate = formatDateNumeric(createdAt).replaceAll(".", "-");
  return `Посылка_${parcelDate}_${today.toISOString().slice(0, 10)}.xlsx`;
}

/** A user dismissing the share sheet is not an error and needs no recovery. */
export function isShareDismissed(error: unknown): boolean {
  return (
    error instanceof DOMException && (error.name === "AbortError" || error.name === "CancelError")
  );
}

function canShareFiles(): boolean {
  if (
    typeof navigator === "undefined" ||
    typeof File === "undefined" ||
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }
  try {
    return navigator.canShare({
      files: [new File([new Uint8Array([0])], "probe.xlsx", { type: XLSX_MIME })],
    });
  } catch {
    return false;
  }
}

function workbookFile(xlsx: typeof import("xlsx"), statement: ParcelStatement): File {
  const rows = buildParcelExportRows(statement);
  const sheet = xlsx.utils.aoa_to_sheet(rows);
  sheet["!cols"] = autoColumnWidths(rows);
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, sheet, PARCEL_EXPORT_SHEET);
  const bytes = xlsx.write(workbook, { bookType: "xlsx", type: "array" });
  return new File([bytes], parcelExportFileName(statement.parcel.createdAt), {
    type: XLSX_MIME,
  });
}

function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const excelExportDelivery: ParcelExportDelivery = {
  canShare: canShareFiles,
  prepare: async (parcel: Parcel): Promise<PreparedParcelExport> => {
    const [xlsx, statement] = await Promise.all([import("xlsx"), getParcelStatement(parcel.id)]);
    if (!statement) throw new Error("Посылка не найдена");
    return { file: workbookFile(xlsx, statement), parcel: statement.parcel };
  },
  share: (file, parcel) =>
    navigator.share({
      files: [file],
      title: "Экспорт посылки",
      text: `Посылка №${parcel.id}`,
    }),
  download: downloadFile,
  isDismissed: isShareDismissed,
};
