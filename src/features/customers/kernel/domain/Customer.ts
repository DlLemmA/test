import { z } from "zod";
import type { CustomerRow } from "@/core/dbSchema";

// ============================================
// Zod Schemas (boundary validation)
// ============================================

export const CustomerCreateSchema = z.object({
  name: z.string().min(1, "Имя обязательно").max(100),
  isSelf: z.boolean().default(false),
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
  readonly isSelf: boolean;

  private constructor(id: number, name: string, isSelf: boolean) {
    this.id = id;
    this.name = name;
    this.isSelf = isSelf;
  }

  static create(input: CustomerCreateInput): Customer {
    return new Customer(0, input.name, input.isSelf);
  }

  static fromPersistence(row: CustomerRow): Customer {
    if (!row.id) throw new Error("Customer must have ID from persistence");
    return new Customer(row.id, row.name, row.isSelf);
  }

  toPersistence(): Omit<CustomerRow, "id"> {
    return { name: this.name, isSelf: this.isSelf };
  }

  update(input: CustomerUpdateInput): Customer {
    return new Customer(this.id, input.name ?? this.name, input.isSelf ?? this.isSelf);
  }
}
