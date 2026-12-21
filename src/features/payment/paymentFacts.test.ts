import { describe, expect, it } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel, ParcelItem, Payment } from "@/features/parcels/kernel/domain";
import { buildParcelStatement, type StatementData } from "@/features/statements/domain/Statement";
import { paymentRead } from "./paymentFacts";

const CREATED_AT = "2026-11-23T00:00:00.000Z";

function data(shippingCostBYN = 30): StatementData {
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
        shippingCostBYN,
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
        trackNumbers: JSON.stringify(["A10"]),
        weightsG: JSON.stringify([100]),
        status: "received",
        createdAt: CREATED_AT,
      }),
      ParcelItem.fromPersistence({
        id: 11,
        parcelId: 1,
        name: "Товар Кати",
        priceCNY: 200,
        priceBYN: 200,
        quantity: 1,
        unit: "pcs",
        customerId: 2,
        trackNumbers: JSON.stringify(["B11"]),
        weightsG: JSON.stringify([200]),
        status: "received",
        createdAt: CREATED_AT,
      }),
    ],
    payments: [
      Payment.create({ parcelId: 1, customerId: 2, itemId: 11, type: "item", paid: true }),
      Payment.create({ parcelId: 1, customerId: 2, type: "shipping", paid: true }),
    ],
  };
}

function read(shippingCostBYN = 30) {
  return paymentRead(buildParcelStatement(data(shippingCostBYN), 1)!);
}

describe("paymentRead", () => {
  it("answers every checkbox question from one statement slice", () => {
    const payment = read();

    expect(payment.forCustomer(2)).toMatchObject({
      id: 2,
      autoPaid: false,
      deliveryInvoiced: true,
      itemIds: [11],
      goodsPaid: true,
      goodsIndeterminate: false,
      hasDelivery: true,
      deliveryPaid: true,
      canPayShipping: true,
      canToggleGoods: true,
    });
    expect(payment.item(11)).toMatchObject({
      id: 11,
      paid: true,
      deliveryShare: 20,
      totalPriceBYN: 200,
    });
    expect(payment.item(999)).toBeNull();
  });

  it("applies an overlay without mutating the loaded statement", () => {
    const statement = buildParcelStatement(data(), 1)!;
    const before = statement.balance.byCustomer.get(2)!.remaining;
    const payment = paymentRead(statement);
    const pending = paymentRead(statement, {
      itemPaid: new Map([[11, false]]),
      shippingPaid: new Map([[2, false]]),
    });

    expect(payment.forCustomer(2).goodsPaid).toBe(true);
    expect(pending.forCustomer(2)).toMatchObject({ goodsPaid: false, deliveryPaid: false });
    expect(pending.forCustomer(2).share.remaining).toBeGreaterThan(before);
    expect(statement.settlement.paidItems.has(11)).toBe(true);
    expect(statement.balance.byCustomer.get(2)!.remaining).toBe(before);
  });

  it("locks self and hides delivery before the invoice exists", () => {
    const self = read().forCustomer(1);
    expect(self).toMatchObject({ canToggleGoods: false, canPayShipping: false });

    const draft = paymentRead(
      buildParcelStatement(
        {
          ...data(),
          parcels: [
            Parcel.fromPersistence({
              id: 1,
              status: "draft",
              boxWeightG: 300,
              shippingCostBYN: 30,
              createdAt: CREATED_AT,
            }),
          ],
        },
        1,
      )!,
    );
    expect(draft.forCustomer(2)).toMatchObject({ hasDelivery: false, canPayShipping: false });

    expect(read(0).forCustomer(2)).toMatchObject({ hasDelivery: false, canPayShipping: false });
  });

  it("builds the write preview snapshot from the same slice", () => {
    expect(read().snapshot()).toEqual({
      paymentState: {
        itemPaid: new Map([
          [10, true],
          [11, true],
        ]),
        shippingPaid: new Map([
          [1, true],
          [2, true],
        ]),
      },
      autoPaidCustomerId: 1,
    });
  });
});
