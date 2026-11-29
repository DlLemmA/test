import { describe, expect, it } from "vitest";
import { Parcel } from "@/features/parcels/kernel/domain/Parcel";
import { ParcelItem } from "@/features/parcels/kernel/domain/ParcelItem";
import { parcelReadModel } from "./ParcelReadModel";

const CREATED_AT = "2026-11-23T00:00:00.000Z";

function parcel(status: Parcel["status"], name?: string) {
  return Parcel.fromPersistence({
    id: 7,
    name,
    status,
    boxWeightG: 300,
    shippingCostBYN: 30,
    createdAt: CREATED_AT,
  });
}

function item(
  id: number,
  overrides: {
    name?: string;
    tracksCompletedAt?: string;
    trackNumbers?: string[];
    weightsG?: number[];
    status?: "ordered" | "received" | "lost";
  } = {},
) {
  const trackNumbers = overrides.trackNumbers ?? ["A"];
  return ParcelItem.fromPersistence({
    id,
    parcelId: 7,
    name: overrides.name ?? `Товар ${id}`,
    priceCNY: 10,
    priceBYN: 10,
    quantity: 1,
    unit: "pcs",
    customerId: 2,
    trackNumbers: JSON.stringify(trackNumbers),
    weightsG: JSON.stringify(overrides.weightsG ?? trackNumbers.map(() => 100)),
    status: overrides.status ?? "received",
    tracksCompletedAt: overrides.tracksCompletedAt,
    createdAt: CREATED_AT,
  });
}

describe("parcelReadModel", () => {
  it("names an empty parcel and says why it cannot ship", () => {
    const model = parcelReadModel(parcel("draft"));

    expect(model.title).toBe("Посылка №7");
    expect(model.nextStep).toBe("Ждёт отправления");
    expect(model.date).toMatchObject({ day: "23" });
    expect(model.shipBlockMessage).toBe(
      "Нельзя отправить пустую посылку. Добавьте хотя бы один товар.",
    );
    expect(model.unconfirmedItemIds.size).toBe(0);
    expect(model.missingWeightItemIds.size).toBe(0);
  });

  it("reads unconfirmed tracks straight from the readiness reason", () => {
    const items = [item(1, { tracksCompletedAt: CREATED_AT }), item(2)];
    const model = parcelReadModel(parcel("draft", "Осенняя"), items);

    expect(model.title).toBe("Осенняя");
    expect([...model.unconfirmedItemIds]).toEqual([2]);
    expect(model.shipBlockMessage).toBe(
      "У 1 товар не отмечены «Треки заполнены». Откройте товар, проверьте треки и поставьте галочку.",
    );
    expect(model.finishHint).toBeNull();
  });

  it("names the unweighed goods behind the finish block", () => {
    const items = [
      item(1, { name: "Кати", trackNumbers: ["A"], weightsG: [0] }),
      item(2, { name: "Потерянный", trackNumbers: ["B"], weightsG: [], status: "lost" }),
      item(3, { name: "Готовый", trackNumbers: ["C"], weightsG: [100] }),
    ];
    const model = parcelReadModel(parcel("received"), items);

    expect([...model.missingWeightItemIds]).toEqual([1]);
    expect(model.finishHint).toBe("Взвесьте все треки или отметьте товар потерянным");
    expect(model.finishBlockMessage).toBe(
      "Нельзя завершить: не взвешены «Кати». Взвесьте треки или отметьте товар потерянным.",
    );
    expect(model.nextStep).toBe("Ждёт распределения");
  });

  it("reports the done status without readiness copy", () => {
    const model = parcelReadModel(parcel("done"), [item(1, { tracksCompletedAt: CREATED_AT })]);

    expect(model.nextStep).toBe("Завершена");
    expect(model.shipBlockMessage).toBeNull();
    expect(model.finishBlockMessage).toBeNull();
  });
});
