// ============================================
// Customer index search — one pure fact derived from the list read model.
// The view owns only the reactive query.
// ============================================

import type { CustomerListFact } from "@/features/statements/service";

export function filterCustomerStatements(
  statements: CustomerListFact[],
  query: string,
): CustomerListFact[] {
  const needle = query.trim().toLocaleLowerCase("ru-RU");
  if (!needle) return statements;
  return statements.filter((statement) =>
    statement.customer.name.toLocaleLowerCase("ru-RU").includes(needle),
  );
}
