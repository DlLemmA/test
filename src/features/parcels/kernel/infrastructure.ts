import { isTestSession } from "@/core/auth";
import {
  getTestSnapshot,
  insertTestRow,
  removeTestRow,
  removeTestRows,
  upsertTestRow,
} from "@/core/testStore";
import {
  fromCloudParcel,
  fromCloudParcelItem,
  fromCloudPayment,
  toCloudParcel,
  toCloudParcelItem,
  toCloudPayment,
  type CachedParcelItemRow,
  type CachedParcelRow,
  type CachedPaymentRow,
} from "@/core/rowMappers";
import { getSupabaseClient } from "@/core/supabase";
import type { Database, Json } from "@/core/supabase.types";
import { requireData, throwWriteError } from "@/core/writeHelpers";
import {
  Parcel,
  ParcelItem,
  Payment,
  type CreatedParcelBatch,
  type ParcelRepository,
  type ParcelItemRepository,
  type ParcelWriteStore,
  type PaymentRepository,
  type PlannedPayment,
} from "./domain";

type CloudParcelRow = Database["public"]["Tables"]["parcels"]["Row"];
type CloudParcelItemRow = Database["public"]["Tables"]["parcel_items"]["Row"];
type CloudPaymentRow = Database["public"]["Tables"]["payments"]["Row"];

// ============================================
// Supabase adapters. Reads come from Supabase (or the DEV test store in
// e2e mode). Writes go straight to Postgres and return saved rows.
// ============================================

function byNewestParcel(
  a: { createdAt: string; id: number },
  b: { createdAt: string; id: number },
): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id;
}

export class SupabaseParcelRepository implements ParcelRepository {
  async findAll(): Promise<Parcel[]> {
    if (isTestSession()) {
      return (
        [...getTestSnapshot().parcels]
          // oxlint-disable-next-line unicorn/no-array-sort
          .sort(byNewestParcel)
          .map(Parcel.fromPersistence)
      );
    }
    const { data, error } = await getSupabaseClient()
      .from("parcels")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      Parcel.fromPersistence(fromCloudParcel(row as CloudParcelRow)),
    );
  }

  async findById(id: number): Promise<Parcel | null> {
    if (isTestSession()) {
      const row = getTestSnapshot().parcels.find((candidate) => candidate.id === id);
      return row ? Parcel.fromPersistence(row) : null;
    }
    const { data, error } = await getSupabaseClient()
      .from("parcels")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) await throwWriteError(error);
    return data ? Parcel.fromPersistence(fromCloudParcel(data as CloudParcelRow)) : null;
  }

  async findByIds(ids: readonly number[]): Promise<Parcel[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    if (isTestSession()) {
      const set = new Set(unique);
      return getTestSnapshot()
        .parcels.filter((candidate) => set.has(candidate.id))
        .map(Parcel.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("parcels")
      .select("*")
      .in("id", unique)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      Parcel.fromPersistence(fromCloudParcel(row as CloudParcelRow)),
    );
  }
}

export class SupabaseParcelItemRepository implements ParcelItemRepository {
  async findByParcelId(parcelId: number): Promise<ParcelItem[]> {
    if (isTestSession()) {
      return getTestSnapshot()
        .parcelItems.filter((row) => row.parcelId === parcelId)
        .map(ParcelItem.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("parcel_items")
      .select("*")
      .eq("parcel_id", parcelId)
      .order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      ParcelItem.fromPersistence(fromCloudParcelItem(row as CloudParcelItemRow)),
    );
  }

  async findByParcelIds(parcelIds: readonly number[]): Promise<ParcelItem[]> {
    const unique = [...new Set(parcelIds)];
    if (unique.length === 0) return [];
    if (isTestSession()) {
      const set = new Set(unique);
      return getTestSnapshot()
        .parcelItems.filter((row) => set.has(row.parcelId))
        .map(ParcelItem.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("parcel_items")
      .select("*")
      .in("parcel_id", unique)
      .order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      ParcelItem.fromPersistence(fromCloudParcelItem(row as CloudParcelItemRow)),
    );
  }

  async findByCustomerId(customerId: number): Promise<ParcelItem[]> {
    if (isTestSession()) {
      return getTestSnapshot()
        .parcelItems.filter((row) => row.customerId === customerId)
        .map(ParcelItem.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("parcel_items")
      .select("*")
      .eq("customer_id", customerId)
      .order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      ParcelItem.fromPersistence(fromCloudParcelItem(row as CloudParcelItemRow)),
    );
  }

  async findAll(): Promise<ParcelItem[]> {
    if (isTestSession()) {
      return getTestSnapshot().parcelItems.map(ParcelItem.fromPersistence);
    }
    const { data, error } = await getSupabaseClient().from("parcel_items").select("*").order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      ParcelItem.fromPersistence(fromCloudParcelItem(row as CloudParcelItemRow)),
    );
  }

  async findById(id: number): Promise<ParcelItem | null> {
    if (isTestSession()) {
      const row = getTestSnapshot().parcelItems.find((candidate) => candidate.id === id);
      return row ? ParcelItem.fromPersistence(row) : null;
    }
    const { data, error } = await getSupabaseClient()
      .from("parcel_items")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) await throwWriteError(error);
    return data
      ? ParcelItem.fromPersistence(fromCloudParcelItem(data as CloudParcelItemRow))
      : null;
  }
}

export class SupabasePaymentRepository implements PaymentRepository {
  async findAll(): Promise<Payment[]> {
    if (isTestSession()) {
      return getTestSnapshot().payments.map(Payment.fromPersistence);
    }
    const { data, error } = await getSupabaseClient().from("payments").select("*").order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      Payment.fromPersistence(fromCloudPayment(row as CloudPaymentRow)),
    );
  }

  async findByParcelId(parcelId: number): Promise<Payment[]> {
    if (isTestSession()) {
      return getTestSnapshot()
        .payments.filter((row) => row.parcelId === parcelId)
        .map(Payment.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("payments")
      .select("*")
      .eq("parcel_id", parcelId)
      .order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      Payment.fromPersistence(fromCloudPayment(row as CloudPaymentRow)),
    );
  }

  async findByParcelIds(parcelIds: readonly number[]): Promise<Payment[]> {
    const unique = [...new Set(parcelIds)];
    if (unique.length === 0) return [];
    if (isTestSession()) {
      const set = new Set(unique);
      return getTestSnapshot()
        .payments.filter((row) => set.has(row.parcelId))
        .map(Payment.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("payments")
      .select("*")
      .in("parcel_id", unique)
      .order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      Payment.fromPersistence(fromCloudPayment(row as CloudPaymentRow)),
    );
  }

  async findByParcelAndCustomer(parcelId: number, customerId: number): Promise<Payment[]> {
    if (isTestSession()) {
      return getTestSnapshot()
        .payments.filter((row) => row.parcelId === parcelId && row.customerId === customerId)
        .map(Payment.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("payments")
      .select("*")
      .eq("parcel_id", parcelId)
      .eq("customer_id", customerId)
      .order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      Payment.fromPersistence(fromCloudPayment(row as CloudPaymentRow)),
    );
  }

  async findByCustomer(customerId: number): Promise<Payment[]> {
    if (isTestSession()) {
      return getTestSnapshot()
        .payments.filter((row) => row.customerId === customerId)
        .map(Payment.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("payments")
      .select("*")
      .eq("customer_id", customerId)
      .order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      Payment.fromPersistence(fromCloudPayment(row as CloudPaymentRow)),
    );
  }

  async save(payment: Payment): Promise<Payment> {
    const persistence = payment.toPersistence();
    if (isTestSession()) {
      if (payment.id === 0) {
        const local = insertTestRow<CachedPaymentRow>("payments", persistence as CachedPaymentRow);
        return Payment.fromPersistence(local);
      }
      const saved = {
        ...(persistence as CachedPaymentRow),
        id: payment.id,
        updatedAt: new Date().toISOString(),
      };
      upsertTestRow("payments", saved);
      return Payment.fromPersistence(saved);
    }

    const supabase = getSupabaseClient();
    const payload = toCloudPayment(persistence);

    if (payment.id === 0) {
      const { data, error } = await supabase.from("payments").insert(payload).select().single();
      if (error) await throwWriteError(error);
      return Payment.fromPersistence(fromCloudPayment(requireData(data) as CloudPaymentRow));
    }

    const { data, error } = await supabase
      .from("payments")
      .update(payload)
      .eq("id", payment.id)
      .select()
      .single();
    if (error) await throwWriteError(error);
    return Payment.fromPersistence(fromCloudPayment(requireData(data) as CloudPaymentRow));
  }
}

export class SupabaseParcelWriteStore implements ParcelWriteStore {
  async saveParcel(parcel: Parcel): Promise<Parcel> {
    const persistence = parcel.toPersistence();
    if (isTestSession()) {
      if (parcel.id === 0) {
        return Parcel.fromPersistence(
          insertTestRow<CachedParcelRow>("parcels", persistence as CachedParcelRow),
        );
      }
      const saved = {
        ...(persistence as CachedParcelRow),
        id: parcel.id,
        updatedAt: new Date().toISOString(),
      };
      upsertTestRow("parcels", saved);
      return Parcel.fromPersistence(saved);
    }

    const supabase = getSupabaseClient();
    const payload = toCloudParcel(persistence);

    if (parcel.id === 0) {
      const { data, error } = await supabase.from("parcels").insert(payload).select().single();
      if (error) await throwWriteError(error);
      return Parcel.fromPersistence(fromCloudParcel(requireData(data) as CloudParcelRow));
    }

    const { data, error } = await supabase
      .from("parcels")
      .update(payload)
      .eq("id", parcel.id)
      .select()
      .single();
    if (error) await throwWriteError(error);
    return Parcel.fromPersistence(fromCloudParcel(requireData(data) as CloudParcelRow));
  }

  async addItems(items: ParcelItem[]): Promise<ParcelItem[]> {
    if (items.length === 0) return [];

    if (isTestSession()) {
      const saved = items.map((item) =>
        insertTestRow<CachedParcelItemRow>(
          "parcelItems",
          item.toPersistence() as CachedParcelItemRow,
        ),
      );
      return saved.map(ParcelItem.fromPersistence);
    }

    const payload = items.map((item) => toCloudParcelItem(item.toPersistence()));
    const { data, error } = await getSupabaseClient().from("parcel_items").insert(payload).select();
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) =>
      ParcelItem.fromPersistence(fromCloudParcelItem(row as CloudParcelItemRow)),
    );
  }

  async createParcelWithItems(
    parcel: Parcel,
    items: ParcelItem[],
    plannedPayments: readonly PlannedPayment[],
  ): Promise<CreatedParcelBatch> {
    if (isTestSession()) {
      const savedParcel = insertTestRow<CachedParcelRow>(
        "parcels",
        parcel.toPersistence() as CachedParcelRow,
      );
      const parcelId = savedParcel.id;
      const savedItems = items.map((item) =>
        insertTestRow<CachedParcelItemRow>("parcelItems", {
          ...item.toPersistence(),
          parcelId,
        } as CachedParcelItemRow),
      );
      const byIndex = new Map<number, number>();
      savedItems.forEach((row, index) => byIndex.set(index, row.id));
      const savedPayments = plannedPayments
        .map((payment) => {
          const itemId =
            payment.itemIndex === undefined ? undefined : byIndex.get(payment.itemIndex);
          if (payment.itemIndex !== undefined && itemId === undefined) return null;
          return insertTestRow<CachedPaymentRow>("payments", {
            parcelId,
            customerId: payment.customerId,
            itemId,
            type: payment.type,
            paid: true,
            paidAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          } as unknown as CachedPaymentRow);
        })
        .filter((row): row is CachedPaymentRow => row !== null);
      return {
        parcel: Parcel.fromPersistence(savedParcel),
        items: savedItems.map(ParcelItem.fromPersistence),
        payments: savedPayments.map(Payment.fromPersistence),
      };
    }

    // The RPC expects camelCase persistence rows (see 0003_atomic_batch.sql).
    const { data, error } = await getSupabaseClient().rpc("create_parcel_with_items", {
      p_parcel: parcel.toPersistence() as unknown as Json,
      p_items: items.map((item) => item.toPersistence()) as unknown as Json[],
      p_payments: plannedPayments as unknown as Json[],
    });
    if (error) await throwWriteError(error);

    const payload = requireData(data) as {
      parcel: CloudParcelRow;
      items: CloudParcelItemRow[];
      payments: CloudPaymentRow[];
    };

    return {
      parcel: Parcel.fromPersistence(fromCloudParcel(payload.parcel)),
      items: (payload.items ?? []).map((row) =>
        ParcelItem.fromPersistence(fromCloudParcelItem(row)),
      ),
      payments: (payload.payments ?? []).map((row) =>
        Payment.fromPersistence(fromCloudPayment(row)),
      ),
    };
  }

  async saveItem(item: ParcelItem): Promise<ParcelItem> {
    const persistence = item.toPersistence();
    if (isTestSession()) {
      const saved = {
        ...(persistence as CachedParcelItemRow),
        id: item.id,
        updatedAt: new Date().toISOString(),
      };
      upsertTestRow("parcelItems", saved);
      return ParcelItem.fromPersistence(saved);
    }

    const supabase = getSupabaseClient();
    const payload = toCloudParcelItem(persistence);
    const { data, error } = await supabase
      .from("parcel_items")
      .update(payload)
      .eq("id", item.id)
      .select()
      .single();
    if (error) await throwWriteError(error);
    return ParcelItem.fromPersistence(fromCloudParcelItem(requireData(data) as CloudParcelItemRow));
  }

  async deleteItem(id: number): Promise<void> {
    if (isTestSession()) {
      removeTestRow("parcelItems", id);
      removeTestRows("payments", (row) => "itemId" in row && row.itemId === id);
      return;
    }
    const { error } = await getSupabaseClient().from("parcel_items").delete().eq("id", id);
    if (error) await throwWriteError(error);
  }

  async deleteParcel(id: number): Promise<void> {
    if (isTestSession()) {
      removeTestRow("parcels", id);
      removeTestRows("parcelItems", (row) => "parcelId" in row && row.parcelId === id);
      removeTestRows("payments", (row) => "parcelId" in row && row.parcelId === id);
      return;
    }
    // Postgres cascades items and payments.
    const { error } = await getSupabaseClient().from("parcels").delete().eq("id", id);
    if (error) await throwWriteError(error);
  }
}

export const parcelRepository = new SupabaseParcelRepository();
export const parcelItemRepository = new SupabaseParcelItemRepository();
export const paymentRepository = new SupabasePaymentRepository();
export const parcelWriteStore = new SupabaseParcelWriteStore();
