// @vitest-environment jsdom
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import CustomerCombo from "./CustomerCombo.vue";

const mocked = vi.hoisted(() => ({
  createCustomer: vi.fn<(input: { name: string; autoPaid: boolean }) => Promise<Customer>>(),
}));

vi.mock("@/features/shared/wiring", () => ({
  customerService: {
    createCustomer: mocked.createCustomer,
  },
}));

const customers = [
  Customer.fromPersistence({ id: 12, name: "Марина", autoPaid: true }),
  Customer.fromPersistence({ id: 14, name: "Еще кто-то Насти", autoPaid: false }),
];

let wrapper: VueWrapper | null = null;

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn<Element["scrollIntoView"]>();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  mocked.createCustomer.mockReset();
  document.body.replaceChildren();
});

function mountCombo(initial = 12 as number | null) {
  wrapper = mount(CustomerCombo, {
    attachTo: document.body,
    props: {
      customers,
      modelValue: initial,
      "onUpdate:modelValue": (value: number | null) => {
        void wrapper?.setProps({ modelValue: value });
      },
    },
  });
  const input = wrapper.find<HTMLInputElement>("#customerComboInput");
  return { input };
}

async function openList(input: ReturnType<typeof mountCombo>["input"]) {
  await input.trigger("focus");
  await vi.waitFor(() => {
    expect(document.body.querySelector('[role="option"]')).not.toBeNull();
  });
}

describe("CustomerCombo", () => {
  it("filters customers, selects one and reports the id", async () => {
    const { input } = mountCombo();
    await openList(input);

    await input.setValue("Еще");
    await vi.waitFor(() => {
      const options = [...document.body.querySelectorAll('[role="option"]')];
      expect(options.map((option) => option.textContent?.trim())).toContain("Еще кто-то Насти");
      expect(options.some((option) => option.textContent?.includes("Создать"))).toBe(true);
    });

    await wrapper!.find('[data-customer-id="14"]').trigger("click");
    await nextTick();

    expect(wrapper!.emitted("update:modelValue")?.at(-1)).toEqual([14]);
    expect(input.element.value).toBe("Еще кто-то Насти");
    expect(document.body.querySelector('[data-create="true"]')).toBeNull();
  });

  it("creates a missing customer from the create option", async () => {
    mocked.createCustomer.mockResolvedValue(
      Customer.fromPersistence({ id: 99, name: "Новый заказчик", autoPaid: false }),
    );
    const created: Customer[] = [];
    const list = [...customers];
    wrapper = mount(CustomerCombo, {
      attachTo: document.body,
      props: {
        customers: list,
        modelValue: 12,
        "onUpdate:modelValue": (value: number | null) => {
          void wrapper?.setProps({ modelValue: value });
        },
      },
      attrs: {
        onCustomerCreated: (customer: Customer) => {
          created.push(customer);
          void wrapper?.setProps({ customers: [...list, customer] });
        },
      },
    });
    const input = wrapper.find<HTMLInputElement>("#customerComboInput");
    await openList(input);
    await input.setValue("Новый заказчик");

    await vi.waitFor(() => {
      expect(wrapper!.find('[data-create="true"]').exists()).toBe(true);
    });
    await wrapper.find('[data-create="true"]').trigger("click");
    await flushPromises();

    expect(mocked.createCustomer).toHaveBeenCalledWith({
      name: "Новый заказчик",
      autoPaid: false,
    });
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([99]);
    expect(wrapper.emitted("customer-created")?.at(-1)).toEqual([
      expect.objectContaining({ id: 99, name: "Новый заказчик" }),
    ]);
    expect(input.element.value).toBe("Новый заказчик");
  });
});
