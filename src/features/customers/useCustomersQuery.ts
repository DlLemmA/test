// Server state for the customer list, owned by pinia-colada.
import { useQuery } from "@pinia/colada";
import { getCustomerStatements } from "@/features/statements/service";

export function useCustomersQuery() {
  return useQuery({
    key: ["customers", "list"],
    query: async () => getCustomerStatements(),
  });
}
