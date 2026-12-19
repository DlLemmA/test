// Server state for the customer list, owned by pinia-colada.
import { useQuery } from "@pinia/colada";
import { getCustomerListFacts } from "@/features/statements/service";
import { customerKeys } from "@/core/queryKeys";

export function useCustomersQuery() {
  return useQuery({
    key: customerKeys.list(),
    query: () => getCustomerListFacts(),
  });
}
