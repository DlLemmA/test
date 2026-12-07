// Server state for customer detail read, owned by pinia-colada.
import { useQuery } from "@pinia/colada";
import { getCustomerStatement } from "@/features/statements/service";
import type { CustomerStatement } from "@/features/statements/service";

export function useCustomerReadQuery(customerId: number) {
  return useQuery({
    key: ["customers", "detail", customerId],
    query: async () => {
      if (!Number.isInteger(customerId) || customerId <= 0) return null;
      return getCustomerStatement(customerId);
    },
    enabled: Number.isInteger(customerId) && customerId > 0,
  });
}