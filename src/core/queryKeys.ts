export const customerKeys = {
  root: ["customers"] as const,
  list: () => [...customerKeys.root, "list"] as const,
  detail: (customerId: number) => [...customerKeys.root, "detail", customerId] as const,
};

export const parcelKeys = {
  root: ["parcels"] as const,
  list: () => [...parcelKeys.root, "list"] as const,
  detail: (parcelId: number) => [...parcelKeys.root, "detail", parcelId] as const,
};
