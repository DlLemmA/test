export const customerKeys = {
  all: ["customers"] as const,
  list: () => ["customers", "list"] as const,
  detail: (customerId: number) => ["customers", "detail", customerId] as const,
};

export const parcelKeys = {
  all: ["parcels"] as const,
  list: () => ["parcels", "list"] as const,
  detail: (parcelId: number) => ["parcels", "detail", parcelId] as const,
};
