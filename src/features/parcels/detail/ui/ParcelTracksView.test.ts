// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import type { ParcelItemUpdateInput } from "@/features/parcels/kernel/domain";
import type { ParcelTracksDeps } from "../useParcelTracks";
import ParcelTracksView from "./ParcelTracksView.vue";

const mocked = vi.hoisted(() => ({ deps: null as ParcelTracksDeps | null }));
vi.mock("../ParcelTracksDeps", () => ({
  get parcelTracksDeps() {
    return mocked.deps;
  },
}));

const CREATED_AT = "2026-12-16T00:00:00.000Z";
const parcel = Parcel.fromPersistence({
  id: 1,
  name: "Посылка Катя",
  status: "draft",
  createdAt: CREATED_AT,
});
const customers = [
  Customer.fromPersistence({ id: 1, name: "Я", autoPaid: true }),
  Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false }),
];

function item(
  id: number,
  overrides: {
    name?: string;
    quantity?: number;
    customerId?: number;
    trackNumbers?: string[];
    tracksCompletedAt?: string;
  } = {},
): ParcelItem {
  return ParcelItem.fromPersistence({
    id,
    parcelId: 1,
    name: overrides.name ?? `Товар ${id}`,
    priceCNY: 10,
    priceBYN: 1.3,
    quantity: overrides.quantity ?? 1,
    unit: "pcs",
    customerId: overrides.customerId ?? 1,
    trackNumbers: JSON.stringify(overrides.trackNumbers ?? []),
    weightsG: "[]",
    status: "shipped",
    tracksCompletedAt: overrides.tracksCompletedAt,
    createdAt: CREATED_AT,
  });
}

function depsFor(initial: ParcelItem[]) {
  let items = [...initial];
  const calls: { itemId: number; input: ParcelItemUpdateInput }[] = [];
  const failNext = { value: false };
  const notify = vi.fn<ParcelTracksDeps["notify"]>();
  const deps: ParcelTracksDeps = {
    async load() {
      return { parcel, items, customers };
    },
    async updateItem(itemId, input) {
      calls.push({ itemId, input });
      if (failNext.value) {
        failNext.value = false;
        throw new Error("network");
      }
      const current = items.find((candidate) => candidate.id === itemId);
      if (!current) throw new Error("missing item");
      const updated = current.update(input);
      items = items.map((candidate) => (candidate.id === itemId ? updated : candidate));
      return updated;
    },
    notify,
  };
  return { deps, calls, failNext, notify };
}

async function mountView(deps: ParcelTracksDeps) {
  mocked.deps = deps;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/parcel/:parcelId/tracks", name: "tracks", component: ParcelTracksView },
      { path: "/parcel/:parcelId", name: "parcel", component: { render: () => null } },
    ],
  });
  await router.push("/parcel/1/tracks");
  await router.isReady();
  const wrapper = mount(ParcelTracksView, {
    attachTo: document.body,
    global: { plugins: [router] },
  });
  await flushPromises();
  await nextTick();
  return wrapper;
}

async function addTag(
  wrapper: ReturnType<typeof mount> | Awaited<ReturnType<typeof mountView>>,
  itemId: number,
  code: string,
) {
  const input = wrapper.find<HTMLInputElement>(`#trackInput-${itemId}`);
  await input.setValue(code);
  await input.trigger("keydown.enter", { key: "Enter" });
  await flushPromises();
  await nextTick();
  return input;
}

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn<Element["scrollIntoView"]>();
});

describe("parcel tracks page", () => {
  it("renders one flat queue with a renamed chip and no section headings", async () => {
    const { deps } = depsFor([
      item(1, { quantity: 2, trackNumbers: ["A-1"] }),
      item(2, { trackNumbers: ["B-1"] }),
      item(3, { trackNumbers: ["C-1"], tracksCompletedAt: CREATED_AT }),
    ]);
    const wrapper = await mountView(deps);

    expect(wrapper.find("h1").text()).toBe("Треки");
    expect(wrapper.text()).toContain("Трек-номера");
    expect(wrapper.find('[data-track-tags="1"]').classes()).toContain("field");
    expect(wrapper.find<HTMLInputElement>("#trackInput-1").attributes("placeholder")).toBe(
      "Введите или вставьте",
    );
    expect(wrapper.text()).toContain("Посылка Катя");
    expect(wrapper.text()).toContain("2 товара");
    expect(wrapper.text()).not.toContain("Осталось:");
    expect(wrapper.find("h2").exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Проверить");
    expect(wrapper.text()).not.toContain("Подтверждено");
    expect(wrapper.findAll(".track-row")).toHaveLength(2);
    expect(wrapper.findAll('[data-confirmed="true"]')).toHaveLength(0);
    expect(wrapper.find('[data-item="2"] .track-row__meta').text()).not.toContain("треков");
    expect(wrapper.findAll("[data-toggle-tracks]")).toHaveLength(2);
    expect(wrapper.findAll("#trackInput-1")).toHaveLength(1);
    expect(wrapper.findAll('[data-track-tag="1:0"]')).toHaveLength(1);
    expect(wrapper.find("#backToParcel").exists()).toBe(true);

    const chip = wrapper.find("[data-unconfirmed-filter]");
    expect(chip.attributes("aria-pressed")).toBe("true");
    expect(chip.text()).toContain("Не подтверждено");
    expect(chip.text()).toContain("2");
    await chip.trigger("click");
    expect(wrapper.findAll(".track-row")).toHaveLength(3);
    expect(wrapper.findAll('[data-confirmed="true"]')).toHaveLength(1);
    expect(wrapper.find("#trackInput-3").exists()).toBe(false);
    wrapper.unmount();
  });

  it("keeps the tag field after 1/1 and adds a second code to the same row", async () => {
    const { deps, calls } = depsFor([item(1), item(2)]);
    const wrapper = await mountView(deps);

    await addTag(wrapper, 1, "  SF-1  ");

    expect(calls).toEqual([{ itemId: 1, input: { trackNumbers: ["SF-1"] } }]);
    expect(wrapper.findAll('[data-track-tag="1:0"]')).toHaveLength(1);
    expect(wrapper.find("#trackInput-1").exists()).toBe(true);
    expect(document.activeElement?.id).toBe("trackInput-1");

    await addTag(wrapper, 1, "SF-2");

    expect(calls.at(-1)).toEqual({ itemId: 1, input: { trackNumbers: ["SF-1", "SF-2"] } });
    expect(wrapper.findAll('[data-track-tag^="1:"]')).toHaveLength(2);
    expect(wrapper.find("#trackInput-1").exists()).toBe(true);
    wrapper.unmount();
  });

  it("does not add a tag while an IME composition is active", async () => {
    const { deps, calls } = depsFor([item(1)]);
    const wrapper = await mountView(deps);

    const input = wrapper.find<HTMLInputElement>("#trackInput-1");
    await input.setValue("ЖД-1");
    await input.trigger("keydown", { key: "Enter", isComposing: true });
    await flushPromises();

    expect(calls).toEqual([]);
    expect(input.element.value).toBe("ЖД-1");
    expect(wrapper.text()).toContain("1 товар");
    expect(wrapper.text()).not.toContain("1 товаров");
    wrapper.unmount();
  });

  it("shows a duplicate error on the row and keeps the typed value", async () => {
    const { deps, calls } = depsFor([item(1, { quantity: 2, trackNumbers: ["A-1"] })]);
    const wrapper = await mountView(deps);

    await addTag(wrapper, 1, "A-1");

    expect(calls).toEqual([]);
    expect(wrapper.find('[data-error="1"]').text()).toContain("уже есть");
    expect(wrapper.find<HTMLInputElement>("#trackInput-1").element.value).toBe("A-1");
    expect(wrapper.find<HTMLInputElement>("#trackInput-1").attributes("aria-invalid")).toBe("true");
    wrapper.unmount();
  });

  it("rolls back a failed tag and returns its code to the field", async () => {
    const { deps, failNext } = depsFor([item(1)]);
    const wrapper = await mountView(deps);
    failNext.value = true;

    await addTag(wrapper, 1, "A-2");
    await flushPromises();

    expect(wrapper.find('[data-error="1"]').text()).toContain("Не удалось сохранить");
    expect(wrapper.findAll('[data-track-tag^="1:"]')).toHaveLength(0);
    expect(wrapper.find<HTMLInputElement>("#trackInput-1").element.value).toBe("A-2");
    wrapper.unmount();
  });

  it("deletes tags and toggles confirmation through the write seam", async () => {
    const { deps, calls, notify } = depsFor([item(2, { trackNumbers: ["B-1", "B-2"] })]);
    const wrapper = await mountView(deps);

    await wrapper.find('[data-remove-track="2:0"]').trigger("click");
    await flushPromises();
    expect(calls.at(-1)).toEqual({ itemId: 2, input: { trackNumbers: ["B-2"] } });

    await wrapper.find('[data-toggle-tracks="2"]').trigger("change");
    await flushPromises();
    expect(calls.at(-1)?.input).toHaveProperty("tracksCompletedAt");
    expect(notify).toHaveBeenCalled();
    wrapper.unmount();
  });

  it("filters the queue by the customer chip and groups rows by customer", async () => {
    const { deps } = depsFor([
      item(1, { name: "Платье", customerId: 2 }),
      item(2, { name: "Сумка", customerId: 1 }),
      item(3, { name: "Очки", customerId: 2 }),
    ]);
    const wrapper = await mountView(deps);
    const chip = wrapper.find("[data-customer-chip]");

    expect(wrapper.findAll(".track-row").map((row) => row.attributes("data-item"))).toEqual([
      "1",
      "3",
      "2",
    ]);
    expect(chip.find(".customer-filter-chip__prefix").text()).toBe("Заказчик:");
    expect(chip.find(".customer-filter-chip__value").text()).toBe("все");

    await chip.trigger("click");
    await flushPromises();
    expect(document.querySelector('[data-customer-option="2"]')).not.toBeNull();
    expect(document.querySelector('[data-customer-option="3"]')).toBeNull();

    document.querySelector<HTMLElement>('[data-customer-option="2"]')?.click();
    await flushPromises();
    expect(wrapper.findAll(".track-row").map((row) => row.attributes("data-item"))).toEqual([
      "1",
      "3",
    ]);
    expect(chip.find(".customer-filter-chip__value").text()).toBe("Катя");

    await wrapper.find("[data-customer-filter-clear]").trigger("click");
    await flushPromises();
    await nextTick();
    expect(wrapper.findAll(".track-row").map((row) => row.attributes("data-item"))).toEqual([
      "1",
      "3",
      "2",
    ]);
    expect(chip.find(".customer-filter-chip__value").text()).toBe("все");
    expect(document.activeElement).toBe(chip.element);

    await chip.trigger("click");
    await flushPromises();
    document.querySelector<HTMLElement>('[data-customer-option="2"]')?.click();
    await flushPromises();
    await chip.trigger("click");
    await flushPromises();
    document.querySelector<HTMLElement>('[data-customer-option="all"]')?.click();
    await flushPromises();
    expect(wrapper.findAll(".track-row").map((row) => row.attributes("data-item"))).toEqual([
      "1",
      "3",
      "2",
    ]);
    wrapper.unmount();
  });

  it("filters the queue and reveals confirmed goods when the chip is off", async () => {
    const { deps } = depsFor([
      item(1, { name: "Платье", quantity: 2, trackNumbers: ["X-1"] }),
      item(2, { name: "Сумка", quantity: 2, trackNumbers: ["Y-1"] }),
      item(3, { trackNumbers: ["Z-1"], tracksCompletedAt: CREATED_AT }),
    ]);
    const wrapper = await mountView(deps);

    await wrapper.find("#tracksSearch").setValue("платье");
    expect(wrapper.findAll(".track-row")).toHaveLength(1);

    await wrapper.find("#tracksSearch").setValue("");
    expect(wrapper.findAll(".track-row")).toHaveLength(2);
    await wrapper.find("[data-unconfirmed-filter]").trigger("click");
    expect(wrapper.findAll(".track-row")).toHaveLength(3);
    expect(wrapper.findAll('[data-confirmed="true"]')).toHaveLength(1);
    wrapper.unmount();
  });
});
