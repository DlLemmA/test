// ============================================
// Item groups: pure presentation facts shared by the detail screen.
// The Vue view owns the markup; this module owns grouping, search matching
// and the user-facing count copy.
// ============================================

import { t } from "@/core/utils";
import type { Customer } from "@/features/customers/kernel/domain";
import { customerLabel } from "@/features/customers/kernel/presentation/CustomerPresentation";
import type { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import { parcelItemStatusInfo } from "@/features/parcels/kernel/presentation/ParcelStatusInfo";
import {
  FOUND_FORMS,
  ITEM_BARE_FORMS,
} from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { itemRowFacts } from "./ItemRowFacts";

/** Which "missing facts" pill is active; null means only the text query applies. */
export type MissingFilter = "tracks" | "weights" | null;

export type ItemGroupsSearchResult = {
  visible: number;
  total: number;
  queryLength: number;
  filter: MissingFilter;
  customerId: number | null;
};

export interface ItemRowView {
  item: ParcelItem;
  position: number;
  searchText: string;
  /** Draft item whose "Треки заполнены" checkbox is still unchecked. */
  needsTrackConfirmation: boolean;
  /** Received tracked item whose weights do not allow finishing yet. */
  needsWeight: boolean;
}

export interface ItemGroupView {
  customerId: number;
  customer?: Customer;
  name: string;
  label: string;
  rows: ItemRowView[];
  visibleRows: ItemRowView[];
}

export interface ItemGroupsView {
  groups: ItemGroupView[];
  result: ItemGroupsSearchResult;
}

/** The readiness ids come from the parcel read model, not a second predicate chain. */
export type ItemReadinessIds = {
  unconfirmedItemIds: ReadonlySet<number>;
  missingWeightItemIds: ReadonlySet<number>;
};

export function buildItemGroups(
  items: ParcelItem[],
  customers: Customer[],
  parcelStatus: Parcel["status"],
  readiness: ItemReadinessIds,
  query: string,
  filter: MissingFilter = null,
  customerId: number | null = null,
): ItemGroupsView {
  const tokens = query.trim().toLocaleLowerCase("ru-RU").split(/\s+/).filter(Boolean);
  const searching = tokens.length > 0 || filter !== null || customerId !== null;
  const customerMap = new Map(customers.map((customer) => [customer.id, customer]));
  const grouped = new Map<number, ParcelItem[]>();

  for (const item of items) {
    const groupItems = grouped.get(item.customerId) ?? [];
    groupItems.push(item);
    grouped.set(item.customerId, groupItems);
  }

  let position = 0;
  let visible = 0;
  const groups: ItemGroupView[] = [];

  for (const [groupCustomerId, groupItems] of grouped) {
    const customer = customerMap.get(groupCustomerId);
    const name = customer?.name || "Без заказчика";
    const rows = groupItems.map((item) => {
      const status = parcelItemStatusInfo(item.status);
      const searchText = [
        item.name,
        name,
        customer?.autoPaid ? "автооплата я" : "",
        status.label,
        ...item.trackNumbers,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("ru-RU");
      const facts = itemRowFacts(parcelStatus, item, false, {
        unconfirmed: readiness.unconfirmedItemIds.has(item.id),
        missingWeight: readiness.missingWeightItemIds.has(item.id),
      });
      return {
        item,
        position: position++,
        searchText,
        needsTrackConfirmation: facts.needsTrackConfirmation,
        needsWeight: facts.needsWeight,
      };
    });
    const visibleRows = rows.filter((row) => {
      if (customerId !== null && groupCustomerId !== customerId) return false;
      if (!tokens.every((token) => row.searchText.includes(token))) return false;
      if (filter === "tracks") return row.needsTrackConfirmation;
      if (filter === "weights") return row.needsWeight;
      return true;
    });
    if (searching && visibleRows.length === 0) continue;
    visible += visibleRows.length;
    groups.push({
      customerId: groupCustomerId,
      customer,
      name,
      label: customerLabel({ name, autoPaid: customer?.autoPaid || false }),
      rows,
      visibleRows,
    });
  }

  return {
    groups,
    result: { visible, total: items.length, queryLength: tokens.length, filter, customerId },
  };
}

export function itemSearchCountText(result: ItemGroupsSearchResult): string {
  const { visible, total, queryLength, filter, customerId } = result;
  if (queryLength === 0 && filter === null && customerId === null) return "";
  if (queryLength === 0) {
    if (filter !== null) {
      const missing = filter === "weights" ? "веса" : "треков";
      return `${t(ITEM_BARE_FORMS, visible)} без ${missing} из ${total}`;
    }
    return `${t(ITEM_BARE_FORMS, visible)} из ${total}`;
  }
  return `${t(FOUND_FORMS, visible)} ${visible} из ${total}`;
}
