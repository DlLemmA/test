import { z } from "zod";
import type { CustomerRow } from "@/core/dbSchema";

// ============================================
// Zod Schemas (boundary validation)
// ============================================

export const customerNameSchema = z
  .string({ error: "Укажите имя заказчика" })
  .trim()
  .min(1, "Укажите имя заказчика")
  .max(100, "Имя заказчика слишком длинное");

export const CustomerCreateSchema = z.object({
  name: customerNameSchema,
  autoPaid: z.boolean().default(false),
});

export const CustomerUpdateSchema = CustomerCreateSchema.partial();

export type CustomerCreateInput = z.infer<typeof CustomerCreateSchema>;
export type CustomerUpdateInput = z.infer<typeof CustomerUpdateSchema>;

// ============================================
// Domain Entity
// ============================================

export class Customer {
  readonly id: number;
  readonly name: string;
  readonly autoPaid: boolean;

  private constructor(id: number, name: string, autoPaid: boolean) {
    this.id = id;
    this.name = name;
    this.autoPaid = autoPaid;
  }

  static create(input: CustomerCreateInput): Customer {
    return new Customer(0, input.name, input.autoPaid);
  }

  static fromPersistence(row: CustomerRow): Customer {
    if (!row.id) throw new Error("Customer must have ID from persistence");
    return new Customer(row.id, row.name, row.autoPaid);
  }

  toPersistence(): Omit<CustomerRow, "id"> {
    return { name: this.name, autoPaid: this.autoPaid };
  }

  update(input: CustomerUpdateInput): Customer {
    return new Customer(this.id, input.name ?? this.name, input.autoPaid ?? this.autoPaid);
  }
}
