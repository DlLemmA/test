import { describe, expect, it } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel } from "@/features/parcels/kernel/domain/Parcel";
import { ParcelItem } from "@/features/parcels/kernel/domain/ParcelItem";
import { Payment } from "@/features/parcels/kernel/domain/Payment";
import {
  buildCustomerStatement,
  buildCustomerStatements,
  buildParcelStatement,
  buildParcelStatements,
  type StatementData,
  withPaymentState,
} from "./Statement";

const CREATED_AT = "2026-11-23T00:00:00.000Z";

function statements(): StatementData {
  return {
    customers: [
      Customer.fromPersistence({ id: 1, name: "Я", autoPaid: true }),
      Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false }),
    ],
    parcels: [
      Parcel.fromPersistence({
        id: 1,
        status: "received",
        boxWeightG: 300,
        shippingCostBYN: 30,
        createdAt: CREATED_AT,
      }),
      Parcel.fromPersistence({
        id: 2,
        status: "received",
        boxWeightG: 100,
        shippingCostBYN: 10,
        createdAt: CREATED_AT,
      }),
    ],
    items: [
      ParcelItem.fromPersistence({
        id: 10,
        parcelId: 1,
        name: "Товар Я",
        priceCNY: 100,
        priceBYN: 100,
        quantity: 1,
        unit: "pcs",
        customerId: 1,
        trackNumbers: "[]",
        weightsG: JSON.stringify([100]),
        status: "received",
        createdAt: CREATED_AT,
      }),
      ParcelItem.fromPersistence({
        id: 11,
        parcelId: 1,
        name: "Товар Кати",
        priceCNY: 100,
        priceBYN: 100,
        quantity: 1,
        unit: "pcs",
        customerId: 2,
        trackNumbers: "[]",
        weightsG: JSON.stringify([200]),
        status: "received",
        createdAt: CREATED_AT,
      }),
      ParcelItem.fromPersistence({
        id: 12,
        parcelId: 2,
        name: "Вторая посылка",
        priceCNY: 50,
        priceBYN: 50,
        quantity: 1,
        unit: "pcs",
        customerId: 2,
        trackNumbers: "[]",
        weightsG: JSON.stringify([100]),
        status: "received",
        createdAt: CREATED_AT,
      }),
    ],
    payments: [
      Payment.fromPersistence({
        id: 1,
        parcelId: 1,
        customerId: 2,
        itemId: 11,
        type: "item",
        paid: true,
        createdAt: CREATED_AT,
      }),
      Payment.fromPersistence({
        id: 2,
        parcelId: 2,
        customerId: 2,
        type: "shipping",
        paid: true,
        createdAt: CREATED_AT,
      }),
    ],
  };
}

describe("statements", () => {
  it("gives a parcel screen and Excel the same weighted balance facts", () => {
    const statement = buildParcelStatement(statements(), 1)!;
    const katya = statement.balance.byCustomer.get(2)!;

    expect(katya.goods.owed).toBe(100);
    expect(katya.delivery.owed).toBeCloseTo(20);
    expect(katya.owed).toBeCloseTo(120);
    expect(statement.balance.totals.owed).toBeCloseTo(230);
    expect(statement.settlement.deliveryInvoiced).toBe(true);
    expect(statement.settlement.paidItems.has(11)).toBe(true);
    expect(statement.settlement.paidItems.has(10)).toBe(true); // self
    expect(buildParcelStatement(statements(), 999)).toBeNull();

    const customer = buildCustomerStatement(statements(), 2)!;
    expect(customer.parcels[0]!.balance.byCustomer.get(2)!.owed).toBeCloseTo(katya.owed);
    expect([...customer.parcels[0]!.settlement.paidItems]).toEqual([
      ...statement.settlement.paidItems,
    ]);
  });

  it("builds one statement per parcel for the index", () => {
    const all = buildParcelStatements(statements());
    expect(all.map((entry) => entry.parcel.id)).toEqual([1, 2]);
    expect(all[1]!.items.map((item) => item.id)).toEqual([12]);
  });

  it("recomputes payment and balance facts for an optimistic update", () => {
    const statement = buildParcelStatement(statements(), 1)!;
    const before = statement.balance.byCustomer.get(2)!;
    const state = {
      itemPaid: new Map<number, boolean>([[11, false]]),
      shippingPaid: new Map<number, boolean>(),
    };
    // The fixture has payments already; clear them through the same input shape
    // the view will use when it mirrors a pending checkbox change.
    const optimistic = withPaymentState(statement, state);

    expect(optimistic.settlement.paidItems.has(11)).toBe(false);
    expect(optimistic.balance.byCustomer.get(2)!.remaining).toBeGreaterThan(before.remaining);
    expect(statement.settlement.paidItems.has(11)).toBe(true);
    expect(statement.balance.byCustomer.get(2)!).toEqual(before);
  });

  it("gives a customer screen the same facts as every parcel card", () => {
    const data = statements();
    const parcel = buildParcelStatement(data, 1)!;
    const customer = buildCustomerStatement(data, 2)!;

    expect(customer.parcelCount).toBe(2);
    expect(customer.items.map((item) => item.id)).toEqual([11, 12]);
    expect(customer.parcels.map((entry) => entry.parcel.id)).toEqual([1, 2]);
    expect(customer.parcels[0]!.balance.byCustomer.get(2)!.owed).toBeCloseTo(
      parcel.balance.byCustomer.get(2)!.owed,
    );
    expect(customer.balance.goods.owed).toBe(150);
    expect(customer.balance.delivery.owed).toBeCloseTo(30);
    expect(customer.balance.owed).toBeCloseTo(180);
    expect(customer.balance.paid).toBeCloseTo(110);
    expect(customer.balance.remaining).toBeCloseTo(70);
  });

  it("does not invoice delivery when the parcel weight is missing", () => {
    const data = statements();
    data.parcels[0] = Parcel.fromPersistence({
      id: 1,
      status: "received",
      shippingCostBYN: 30,
      createdAt: CREATED_AT,
    });

    const statement = buildParcelStatement(data, 1)!;
    expect(statement.settlement.deliveryInvoiced).toBe(false);
    expect(statement.balance.byCustomer.get(2)!.delivery.owed).toBe(0);
    expect(statement.balance.byCustomer.get(2)!.owed).toBe(100);

    const customer = buildCustomerStatement(data, 2)!;
    expect(customer.parcels[0]!.settlement.deliveryInvoiced).toBe(false);
    expect(customer.parcels[0]!.balance.byCustomer.get(2)!.delivery.owed).toBe(0);
  });

  it("leaves delivery shares empty when the invoice has no price", () => {
    const data = statements();
    data.parcels[0] = Parcel.fromPersistence({
      id: 1,
      status: "received",
      boxWeightG: 300,
      shippingCostBYN: 0,
      createdAt: CREATED_AT,
    });

    const parcel = buildParcelStatement(data, 1)!;
    expect(parcel.settlement.deliveryInvoiced).toBe(false);
    expect(parcel.balance.deliveryByItem.size).toBe(0);
    expect(parcel.balance.byCustomer.get(2)!.delivery.owed).toBe(0);

    const customer = buildCustomerStatement(data, 2)!;
    expect(customer.parcels[0]!.balance.deliveryByItem.size).toBe(0);
    expect(customer.parcels[0]!.balance.byCustomer.get(2)!.delivery.owed).toBe(0);
  });

  it("keeps the self customer fully paid in the customer list too", () => {
    const customers = buildCustomerStatements(statements());
    expect(customers.map((entry) => entry.customer.id)).toEqual([1, 2]);
    expect(customers[0]!.balance.remaining).toBe(0);
    expect(customers[1]!.balance.remaining).toBeCloseTo(70);

    const data = statements();
    const parcelTotals = [1, 2].map((id) => buildParcelStatement(data, id)!.balance.totals.owed);
    const customerOwed = customers.reduce((sum, entry) => sum + entry.balance.owed, 0);
    expect(customerOwed).toBeCloseTo(parcelTotals[0]! + parcelTotals[1]!);
  });
});
