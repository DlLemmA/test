// UI store — cross-screen client state owned by Pinia.
import { defineStore } from "pinia";

export const useUiStore = defineStore("ui", () => {
  let currentParcelId: number | null = null;

  return {
    get currentParcelId(): number | null {
      return currentParcelId;
    },
    setCurrentParcelId(id: number | null): void {
      currentParcelId = id;
    },
  };
});
