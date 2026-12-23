import { reactive } from "vue";

export type VariantKey = "detail" | "wizard" | "tracks" | "customer";
export type Variant = "A" | "B" | "C";

export const VARIANT_KEYS: VariantKey[] = ["detail", "wizard", "tracks", "customer"];

function initialVariant(key: VariantKey): Variant {
  try {
    const params = new URLSearchParams(window.location.search);
    // Older links used one `task` parameter for both task screens.
    const raw = params.get(key) ?? (key === "tracks" ? params.get("task") : null);
    return raw === "B" || raw === "C" ? raw : "A";
  } catch {
    return "A";
  }
}

export const ui = reactive({
  accountOpen: false,
  signOutConfirmOpen: false,
  protoOpen: false,
  variants: {
    detail: initialVariant("detail"),
    wizard: initialVariant("wizard"),
    tracks: initialVariant("tracks"),
    customer: initialVariant("customer"),
  } as Record<VariantKey, Variant>,
});

export function persistVariants(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    params.delete("task");
    params.delete("list");
    for (const key of VARIANT_KEYS) {
      if (ui.variants[key] === "A") params.delete(key);
      else params.set(key, ui.variants[key]);
    }
    const query = params.toString();
    const url = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", url);
  } catch {
    // URL is only a convenience for sharing a variant combo.
  }
}

export function setVariantValue(key: VariantKey, value: Variant): void {
  ui.variants[key] = value;
  persistVariants();
}
