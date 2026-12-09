// ============================================
// DEV-only fixtures. Production builds never install this; e2e seeds the
// in-memory cache and enters a fake session without touching Supabase.
// ============================================

import { enableTestSession } from "./auth";
import {
  getTestSnapshot,
  insertTestRow,
  removeTestRows,
  replaceTestStore,
  updateTestRow,
} from "./testStore";
import { ITEM_STATUSES, PARCEL_STATUSES, PAYMENT_TYPES, UNITS, type DbSnapshot } from "./dbSchema";
import type { CachedRow, CachedTable } from "./rowMappers";

type AnyRow = Record<string, unknown> & { id?: number; updatedAt?: string };

export interface TestTable {
  clear(): Promise<void>;
  get(id: number): Promise<AnyRow | undefined>;
  add(row: AnyRow): Promise<AnyRow>;
  bulkAdd(rows: readonly AnyRow[]): Promise<AnyRow[]>;
  update(id: number, changes: AnyRow): Promise<AnyRow>;
  toArray(): Promise<AnyRow[]>;
}

type TestStore = Record<CachedTable, TestTable>;

type TestSchema = {
  parcelStatus: typeof PARCEL_STATUSES;
  itemStatus: typeof ITEM_STATUSES;
  paymentType: typeof PAYMENT_TYPES;
  unit: typeof UNITS;
  replaceAll(snapshot: DbSnapshot): Promise<void>;
};

declare global {
  interface Window {
    appCache: TestStore;
    appSchema: TestSchema;
    appAuth: { enterTestMode(): void };
  }
}

function testTable(table: CachedTable): TestTable {
  const rows = () => getTestSnapshot()[table] as unknown as AnyRow[];

  return {
    async toArray() {
      return rows().map((row) => Object.assign({}, row));
    },
    async get(id) {
      const found = rows().find((row) => row.id === id);
      return found ? { ...found } : undefined;
    },
    async add(row) {
      return Object.assign(
        {},
        insertTestRow(table, row as unknown as CachedRow) as unknown as AnyRow,
      );
    },
    async bulkAdd(incoming) {
      const prepared = incoming.map(
        (row) => insertTestRow(table, row as unknown as CachedRow) as unknown as AnyRow,
      );
      return prepared.map((row) => Object.assign({}, row));
    },
    async update(id, changes) {
      return Object.assign(
        {},
        updateTestRow(table, id, changes as Partial<CachedRow>) as unknown as AnyRow,
      );
    },
    async clear() {
      removeTestRows(table, () => true);
    },
  };
}

export function installTestSeam(): void {
  if (!import.meta.env.DEV) return;

  window.appCache = {
    customers: testTable("customers"),
    parcels: testTable("parcels"),
    parcelItems: testTable("parcelItems"),
    payments: testTable("payments"),
  };
  window.appSchema = {
    parcelStatus: PARCEL_STATUSES,
    itemStatus: ITEM_STATUSES,
    paymentType: PAYMENT_TYPES,
    unit: UNITS,
    async replaceAll(snapshot) {
      replaceTestStore(snapshot);
    },
  };
  window.appAuth = { enterTestMode: enableTestSession };
}
