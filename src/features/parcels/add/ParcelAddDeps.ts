// ============================================
// Parcel add adapters — the only file that knows the concrete repositories.
// The view receives ready options through this seam and never imports infra.
// ============================================

import { Customer } from "@/features/customers/kernel/domain";
import { isTestSession } from "@/core/auth";
import { customerRepository } from "@/features/customers/kernel/infrastructure";
import { Parcel } from "@/features/parcels/kernel/domain";
import { parcelRepository } from "@/features/parcels/kernel/infrastructure";
import { getTestSnapshot } from "@/core/testStore";

export type ParcelAddOptions = {
  drafts: Parcel[];
  customers: Customer[];
};

export type ParcelAddDeps = {
  loadOptions(): Promise<ParcelAddOptions>;
};

export function parcelAddDeps(): ParcelAddDeps {
  return {
    loadOptions: async () => {
      if (isTestSession()) {
        const snap = getTestSnapshot();
        return {
          drafts: snap.parcels
            .filter((parcel) => parcel.status === "draft")
            .map((row) => Parcel.fromPersistence(row)),
          customers: snap.customers.map((row) => Customer.fromPersistence(row)),
        };
      }
      const [parcels, customers] = await Promise.all([
        parcelRepository.findAll(),
        customerRepository.findAll(),
      ]);
      return {
        drafts: parcels.filter((parcel) => parcel.status === "draft"),
        customers,
      };
    },
  };
}
