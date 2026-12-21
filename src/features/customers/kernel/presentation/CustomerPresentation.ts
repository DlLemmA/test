// ============================================
// Customer presentation: labels, initials and name equivalence.
// UI copy belongs here; the domain keeps only customer facts.
// ============================================

import { kg } from "@/core/utils";
import { itemsWeightG, type WeightLike } from "@/features/parcels/kernel/domain";

export const CUSTOMER_FORMS =
  "нет заказчиков | {count} заказчик | {count} заказчика | {count} заказчиков";

/** One person's brought weight across all their items, or null when unknown. */
export function broughtWeight(items: readonly WeightLike[]): string | null {
  const grams = itemsWeightG(items);
  return grams > 0 ? `${kg(grams)} кг` : null;
}

export type CustomerLike = { name: string; autoPaid: boolean };

/** Display name. Auto-pay is a status (`autoPaid`), not part of the name. */
export function customerLabel(customer: CustomerLike): string {
  return customer.name;
}

export function customerInitials(customer: CustomerLike): string {
  return (
    customer.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() || "")
      .join("") || "?"
  );
}

/** Normalizes typed names for matching; strips legacy "(я)" suffix. */
export function customerKey(value: string): string {
  return value
    .trim()
    .replace(/\s*\(я\)\s*$/i, "")
    .toLocaleLowerCase("ru-RU");
}

export function findCustomerByName<T extends { name: string }>(
  customers: T[],
  value: string,
): T | undefined {
  const key = customerKey(value);
  if (!key) return undefined;
  return customers.find((customer) => customerKey(customer.name) === key);
}

const NO_MATCH = -1;
const EXACT = 0;
const PREFIX = 1;
const WORD_PREFIX = 2;
const SUBSTRING = 3;

function matchScore(customer: CustomerLike, key: string): number {
  const name = customer.name.toLocaleLowerCase("ru-RU");

  // With no query, show everyone; auto-paid customers simply go first.
  if (!key) return customer.autoPaid ? EXACT : PREFIX;
  if (customerKey(customer.name) === key) return EXACT;
  if (name.startsWith(key)) return PREFIX;
  if (name.split(/\s+/).some((word) => word.startsWith(key))) return WORD_PREFIX;
  if (name.includes(key)) return SUBSTRING;
  return NO_MATCH;
}

/** Best matches first; ties keep the original customer order. */
export function rankCustomers<T extends CustomerLike>(customers: T[], query: string): T[] {
  const key = customerKey(query);
  return (
    customers
      .map((customer, index) => ({ customer, index, score: matchScore(customer, key) }))
      .filter(({ score }) => score !== NO_MATCH)
      // Sorts the freshly mapped array; callers' input keeps its order.
      // oxlint-disable-next-line unicorn/no-array-sort
      .sort((a, b) => a.score - b.score || a.index - b.index)
      .map(({ customer }) => customer)
  );
}
