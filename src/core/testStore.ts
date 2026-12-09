// ============================================
// DEV/e2e in-memory store. Production never reads or writes it; the test seam
// and test-session adapters use it so fixtures run without Supabase.
// ============================================

import type { DbSnapshot } from "./dbSchema";
import { isTestMode } from "./testMode";
import type {
  CachedCustomerRow,
  CachedParcelItemRow,
  CachedParcelRow,
  CachedPaymentRow,
  CachedRow,
  CachedSnapshot,
  CachedTable,
} from "./rowMappers";

const TEST_STORE_KEY = "pindo-e2e-store";

function isRows(value: unknown): boolean {
  return Array.isArray(value);
}

export function emptySnapshot(): CachedSnapshot {
  return { customers: [], parcels: [], parcelItems: [], payments: [] };
}

function load(): CachedSnapshot | null {
  if (!isTestMode()) return null;
  try {
    const raw = sessionStorage.getItem(TEST_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSnapshot>;
    if (
      !isRows(parsed.customers) ||
      !isRows(parsed.parcels) ||
      !isRows(parsed.parcelItems) ||
      !isRows(parsed.payments)
    ) {
      return null;
    }
    return parsed as CachedSnapshot;
  } catch {
    return null;
  }
}

let snapshot = load() ?? emptySnapshot();

function persist(next: CachedSnapshot): void {
  if (!isTestMode()) return;
  try {
    sessionStorage.setItem(TEST_STORE_KEY, JSON.stringify(next));
  } catch {
    // sessionStorage can be unavailable or full; fixtures will simply not survive reload.
  }
}

function commit(next: CachedSnapshot): void {
  snapshot = {
    customers: next.customers.map((row) => ({ ...row })),
    parcels: next.parcels.map((row) => ({ ...row })),
    parcelItems: next.parcelItems.map((row) => ({ ...row })),
    payments: next.payments.map((row) => ({ ...row })),
  };
  persist(snapshot);
}

export function getTestSnapshot(): CachedSnapshot {
  return snapshot;
}

export function clearTestStore(): void {
  snapshot = emptySnapshot();
  try {
    sessionStorage.removeItem(TEST_STORE_KEY);
  } catch {
    // Ignore storage errors; the in-memory snapshot is still cleared.
  }
}

function normalize<T extends { id?: number; updatedAt?: string }>(
  rows: readonly T[],
): Array<T & { id: number; updatedAt: string }> {
  const maxId = rows.reduce((max, row) => Math.max(max, row.id ?? 0), 0);
  let id = maxId + 1;
  const now = new Date().toISOString();
  return rows.map((row) => ({
    ...row,
    id: row.id ?? id++,
    updatedAt: row.updatedAt ?? now,
  }));
}

export function replaceTestStore(next: DbSnapshot): void {
  commit({
    customers: normalize(next.customers),
    parcels: normalize(next.parcels),
    parcelItems: normalize(next.parcelItems),
    payments: normalize(next.payments),
  });
}

function mutateTable(table: CachedTable, update: (rows: CachedRow[]) => CachedRow[]): void {
  const rows = snapshot[table] as CachedRow[];
  commit({ ...snapshot, [table]: update(rows) } as CachedSnapshot);
}

export function upsertTestRow(table: CachedTable, row: CachedRow): void {
  mutateTable(table, (rows) => {
    const index = rows.findIndex((candidate) => candidate.id === row.id);
    if (index === -1) return [...rows, row];
    return [...rows.slice(0, index), row, ...rows.slice(index + 1)];
  });
}

export function appendTestRows(table: CachedTable, incoming: CachedRow[]): void {
  if (incoming.length === 0) return;
  mutateTable(table, (rows) => [...rows, ...incoming]);
}

function nextId(table: CachedTable): number {
  return (snapshot[table] as CachedRow[]).reduce((max, row) => Math.max(max, row.id), 0) + 1;
}

export function insertTestRow<T extends CachedRow>(
  table: CachedTable,
  row: Omit<T, "id" | "updatedAt"> & { id?: number },
): T {
  const saved = {
    ...row,
    id: row.id ?? nextId(table),
    updatedAt: new Date().toISOString(),
  } as T;
  upsertTestRow(table, saved);
  return saved;
}

export function updateTestRow<T extends CachedRow>(
  table: CachedTable,
  id: number,
  changes: Partial<T>,
): T {
  const current = (snapshot[table] as T[]).find((row) => row.id === id);
  if (!current) throw new Error(`Нет строки ${table}#${id}`);
  const saved = { ...current, ...changes, id, updatedAt: new Date().toISOString() } as T;
  upsertTestRow(table, saved);
  return saved;
}

export function removeTestRow(table: CachedTable, id: number): void {
  mutateTable(table, (rows) => rows.filter((row) => row.id !== id));
}

export function removeTestRows(table: CachedTable, predicate: (row: CachedRow) => boolean): void {
  mutateTable(table, (rows) => rows.filter((row) => !predicate(row)));
}

export type TestSnapshotTables = {
  customers: CachedCustomerRow[];
  parcels: CachedParcelRow[];
  parcelItems: CachedParcelItemRow[];
  payments: CachedPaymentRow[];
};
