import { z } from "zod";
import {
  Customer,
  CustomerCreateSchema,
  CustomerUpdateSchema,
  type CustomerCreateInput,
  type CustomerRepository,
  type CustomerUpdateInput,
  type CustomerWriteStore,
} from "@/features/customers/kernel/domain";

function validated<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new Error(result.error.issues[0]?.message ?? "Некорректные данные");
  }
  return result.data;
}

// The only writer of customers.
export class CustomerService {
  constructor(
    private readonly repo: CustomerRepository,
    private readonly writes: CustomerWriteStore,
  ) {}

  async findAll(): Promise<Customer[]> {
    return this.repo.findAll();
  }

  async findById(id: number): Promise<Customer | null> {
    return this.repo.findById(id);
  }

  async getAutoPaidCustomer(): Promise<Customer | null> {
    const all = await this.findAll();
    return all.find((c) => c.autoPaid) ?? null;
  }

  async createCustomer(input: CustomerCreateInput): Promise<Customer> {
    const data = validated(CustomerCreateSchema, input);
    await this.validateUniqueName(data.name);
    return this.writes.save(Customer.create(data));
  }

  async updateCustomer(id: number, input: CustomerUpdateInput): Promise<Customer> {
    const data = validated(CustomerUpdateSchema, input);
    const existing = await this.requireCustomer(id);
    if (data.name !== undefined) await this.validateUniqueName(data.name, id);
    return this.writes.save(existing.update(data));
  }

  async deleteCustomer(id: number): Promise<void> {
    await this.requireCustomer(id);
    await this.writes.delete(id);
  }

  async ensureAutoPaidCustomerExists(name: string): Promise<Customer> {
    const existing = await this.getAutoPaidCustomer();
    if (existing) return existing;
    return this.writes.save(Customer.create({ name, autoPaid: true }));
  }

  async validateUniqueName(name: string, excludeId?: number): Promise<void> {
    const all = await this.repo.findAll();
    if (all.some((c) => c.name === name && c.id !== excludeId)) {
      throw new Error("Заказчик с таким именем уже существует");
    }
  }

  private async requireCustomer(id: number): Promise<Customer> {
    const customer = await this.repo.findById(id);
    if (!customer) throw new Error("Заказчик не найден");
    return customer;
  }
}
