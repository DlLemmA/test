import { describe, expect, it } from "vitest";
import { byn, kg } from "@/core/utils";
import { Customer } from "@/features/customers/kernel/domain";
import { buildParcelStatement, type StatementData } from "@/features/statements/domain/Statement";
import type { PaymentState } from "@/features/parcels/kernel/domain";
import { Parcel } from "@/features/parcels/kernel/domain/Parcel";
import { ParcelItem } from "@/features/parcels/kernel/domain/ParcelItem";
import { buildParcelDetailFacts } from "./ParcelDetailFacts";

const CREATED_AT = "2026-11-23T00:00:00.000Z";

function data(weightsG = JSON.stringify([120])): StatementData {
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
        weightsG,
        status: "received",
        createdAt: CREATED_AT,
      }),
    ],
    payments: [],
  };
}

describe("buildParcelDetailFacts", () => {
  it("derives every detail-screen fact from one statement", () => {
    const statement = buildParcelStatement(data(), 1)!;
    const facts = buildParcelDetailFacts(statement, null);

    expect(facts.parcel.id).toBe(1);
    expect(facts.items.map((item) => item.id)).toEqual([10, 11]);
    expect(facts.customers.map((customer) => customer.id)).toEqual([1, 2]);
    expect(facts.trackNumbers).toEqual(["A10", "B11"]);
    expect(facts.tracksRemaining).toBe(0);
    expect(facts.tracksRemainingText).toBe("Все треки добавлены");
    expect(facts.nextStep).toBe("Ждёт распределения");
    expect(facts.calculation.meta[0]).toEqual({ label: "Позиций", value: "2" });
    expect(facts.calculation.meta[1]).toEqual({ label: "Вес коробки", value: `${kg(300)} кг` });
    expect(facts.calculation.meta[4]).toEqual({
      label: "Доставка / вес коробки",
      value: `${byn(100)}/кг`,
    });
    expect(facts.unpaidItemsHint).toBe("Не оплачено: 1 товар. Долг останется после завершения");
    expect(facts.finishHint).toBeNull();
    expect(facts.finishBlockMessage).toBeNull();
    expect(facts.shipBlockMessage).toContain("не отмечены «Треки заполнены»");
    expect([...facts.unconfirmedItemIds]).toEqual([10, 11]);
    expect(facts.missingWeightItemIds.size).toBe(0);
  });

  it("applies a pending payment without mutating the loaded statement", () => {
    const statement = buildParcelStatement(data(), 1)!;
    const owedBefore = statement.balance.byCustomer.get(2)!.remaining;
    const pending: PaymentState = {
      itemPaid: new Map([[11, true]]),
      shippingPaid: new Map(),
    };

    const facts = buildParcelDetailFacts(statement, pending);

    expect(facts.unpaidItemsHint).toBeNull();
    expect(facts.balances.get(2)!.remaining).toBeLessThan(owedBefore);
    expect(statement.settlement.paidItems.has(11)).toBe(false);
    expect(statement.balance.byCustomer.get(2)!.remaining).toBe(owedBefore);
  });

  it("counts missing track numbers for the draft tracks call to action", () => {
    const input = data();
    input.parcels = [
      Parcel.fromPersistence({
        id: 1,
        status: "draft",
        createdAt: CREATED_AT,
      }),
    ];
    input.items = [
      ParcelItem.fromPersistence({
        id: 10,
        parcelId: 1,
        name: "Товар Я",
        priceCNY: 100,
        priceBYN: 100,
        quantity: 3,
        unit: "pcs",
        customerId: 1,
        trackNumbers: JSON.stringify(["A10"]),
        weightsG: JSON.stringify([]),
        status: "shipped",
        createdAt: CREATED_AT,
      }),
    ];

    const facts = buildParcelDetailFacts(buildParcelStatement(input, 1)!, null);

    expect(facts.tracksRemaining).toBe(2);
    expect(facts.tracksRemainingText).toBe("Осталось: 2 трека");
  });

  it("reports missing weights with the same copy as the finish button", () => {
    const statement = buildParcelStatement(data(JSON.stringify([])), 1)!;
    const facts = buildParcelDetailFacts(statement, null);

    expect(facts.finishHint).toBe("Взвесьте все треки или отметьте товар потерянным");
    expect(facts.finishBlockMessage).toBe(
      "Нельзя завершить: не взвешены «Товар Кати». Взвесьте треки или отметьте товар потерянным.",
    );
    expect([...facts.missingWeightItemIds]).toEqual([11]);
  });
});
