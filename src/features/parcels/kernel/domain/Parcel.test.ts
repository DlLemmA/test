import { describe, expect, it } from "vitest";
import { Parcel } from "./Parcel";

describe("Parcel", () => {
  it("sets completedAt when a received parcel is marked done", () => {
    const received = Parcel.fromPersistence({
      id: 1,
      status: "received",
      createdAt: "2026-01-02T00:00:00.000Z",
      shippedAt: "2026-01-03T00:00:00.000Z",
      receivedAt: "2026-01-04T00:00:00.000Z",
      boxWeightG: 600,
      shippingCostBYN: 12,
    });

    const done = received.markAsDone();

    expect(done.status).toBe("done");
    expect(done.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
