import { isTestSession } from "@/core/auth";
import { fromCloudCustomer, toCloudCustomer, type CachedCustomerRow } from "@/core/rowMappers";
import { getSupabaseClient } from "@/core/supabase";
import { requireData, throwWriteError } from "@/core/writeHelpers";
import { Customer, type CustomerRepository, type CustomerWriteStore } from "./domain";
import { getTestSnapshot, insertTestRow, removeTestRow, upsertTestRow } from "@/core/testStore";

// ============================================
// Supabase adapters. Reads come from Supabase (or the DEV test store in
// e2e mode). Writes go straight to Postgres and return the saved row.
// ============================================

export class SupabaseCustomerRepository implements CustomerRepository {
  async findAll(): Promise<Customer[]> {
    if (isTestSession()) {
      return (
        [...getTestSnapshot().customers]
          // oxlint-disable-next-line unicorn/no-array-sort
          .sort((a, b) => a.id - b.id)
          .map(Customer.fromPersistence)
      );
    }
    const { data, error } = await getSupabaseClient().from("customers").select("*").order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) => Customer.fromPersistence(fromCloudCustomer(row)));
  }

  async findById(id: number): Promise<Customer | null> {
    if (isTestSession()) {
      const row = getTestSnapshot().customers.find((candidate) => candidate.id === id);
      return row ? Customer.fromPersistence(row) : null;
    }
    const { data, error } = await getSupabaseClient()
      .from("customers")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) await throwWriteError(error);
    return data ? Customer.fromPersistence(fromCloudCustomer(data)) : null;
  }

  async findByIds(ids: readonly number[]): Promise<Customer[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    if (isTestSession()) {
      const set = new Set(unique);
      return getTestSnapshot()
        .customers.filter((candidate) => set.has(candidate.id))
        .map(Customer.fromPersistence);
    }
    const { data, error } = await getSupabaseClient()
      .from("customers")
      .select("*")
      .in("id", unique)
      .order("id");
    if (error) await throwWriteError(error);
    return (data ?? []).map((row) => Customer.fromPersistence(fromCloudCustomer(row)));
  }
}

export class SupabaseCustomerWriteStore implements CustomerWriteStore {
  async save(customer: Customer): Promise<Customer> {
    const persistence = customer.toPersistence();

    if (isTestSession()) {
      if (customer.id > 0) {
        const saved = {
          ...(persistence as CachedCustomerRow),
          id: customer.id,
          updatedAt: new Date().toISOString(),
        };
        upsertTestRow("customers", saved);
        return Customer.fromPersistence(saved);
      }
      const local = insertTestRow<CachedCustomerRow>("customers", persistence as CachedCustomerRow);
      return Customer.fromPersistence(local);
    }

    const supabase = getSupabaseClient();
    const payload = toCloudCustomer(persistence);

    if (customer.id === 0) {
      const { data, error } = await supabase.from("customers").insert(payload).select().single();
      if (error) await throwWriteError(error);
      return Customer.fromPersistence(fromCloudCustomer(requireData(data)));
    }

    const { data, error } = await supabase
      .from("customers")
      .update(payload)
      .eq("id", customer.id)
      .select()
      .single();
    if (error) await throwWriteError(error);
    return Customer.fromPersistence(fromCloudCustomer(requireData(data)));
  }

  async delete(id: number): Promise<void> {
    if (isTestSession()) {
      removeTestRow("customers", id);
      return;
    }
    const { error } = await getSupabaseClient().from("customers").delete().eq("id", id);
    if (error) await throwWriteError(error);
  }
}

export const customerRepository = new SupabaseCustomerRepository();
export const customerWriteStore = new SupabaseCustomerWriteStore();
