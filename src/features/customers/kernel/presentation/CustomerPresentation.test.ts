import { describe, expect, it } from "vitest";
import { t } from "@/core/utils";
import {
  CUSTOMER_FORMS,
  customerInitials,
  broughtWeight,
  customerKey,
  customerLabel,
  findCustomerByName,
  rankCustomers,
} from "./CustomerPresentation";

const katya = { id: 2, name: "Катя", autoPaid: false };
const autoPaidCustomer = { id: 1, name: "Марина", autoPaid: true };

describe("customer presentation", () => {
  it("labels use the name; auto-pay is status, not a suffix", () => {
    expect(customerLabel(katya)).toBe("Катя");
    expect(customerLabel(autoPaidCustomer)).toBe("Марина");
    expect(katya.name).toBe("Катя");
  });

  it("uses name initials for avatars", () => {
    expect(customerInitials(autoPaidCustomer)).toBe("М");
    expect(customerInitials({ name: "Иван Иванов", autoPaid: false })).toBe("ИИ");
    expect(customerInitials({ name: "  ", autoPaid: false })).toBe("?");
  });

  it("compares typed names and displayed labels equally", () => {
    expect(customerKey(" Марина (Я) ")).toBe("марина");
    expect(findCustomerByName([katya, autoPaidCustomer], "марина")?.id).toBe(1);
    expect(findCustomerByName([katya, autoPaidCustomer], customerLabel(autoPaidCustomer))?.id).toBe(
      1,
    );
    expect(findCustomerByName([katya, autoPaidCustomer], "нет")).toBeUndefined();
  });

  it("ranks exact matches first and puts auto-paid first without a query", () => {
    const customers = [katya, { id: 3, name: "Катя Петрова", autoPaid: false }, autoPaidCustomer];
    expect(rankCustomers(customers, "").map((c) => c.id)).toEqual([1, 2, 3]);
    expect(rankCustomers(customers, "катя").map((c) => c.id)).toEqual([2, 3]);
    expect(rankCustomers(customers, "петрова").map((c) => c.id)).toEqual([3]);
  });

  it("pluralizes customer counts with four forms", () => {
    expect(t(CUSTOMER_FORMS, 0)).toBe("нет заказчиков");
    expect(t(CUSTOMER_FORMS, 1)).toBe("1 заказчик");
    expect(t(CUSTOMER_FORMS, 3)).toBe("3 заказчика");
    expect(t(CUSTOMER_FORMS, 11)).toBe("11 заказчиков");
  });

  it("shows brought kilograms only when the weight is known", () => {
    expect(broughtWeight([])).toBeNull();
    expect(broughtWeight([{ weightsG: [] }])).toBeNull();
    expect(broughtWeight([{ weightsG: [420, 380] }, { weightsG: [210] }])).toBe("1.010 кг");
  });
});
