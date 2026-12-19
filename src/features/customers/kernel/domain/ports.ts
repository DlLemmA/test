import type { Customer } from "./Customer";

// Ports — reads are separated from writes so no view can bypass the rules.
export interface CustomerRepository {
  findAll(): Promise<Customer[]>;
  findById(id: number): Promise<Customer | null>;
  findByIds(ids: readonly number[]): Promise<Customer[]>;
}

export interface CustomerWriteStore {
  save(customer: Customer): Promise<Customer>;
  delete(id: number): Promise<void>;
}
