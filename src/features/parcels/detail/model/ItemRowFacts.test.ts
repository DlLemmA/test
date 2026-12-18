import { describe, expect, it } from "vitest";
import { itemRowFacts, itemStageFacts, type ItemFactsInput } from "./ItemRowFacts";

const item = (overrides: Partial<ItemFactsInput> = {}): ItemFactsInput => ({
  status: "received",
  weightsG: [200],
  trackNumbers: ["A"],
  ...overrides,
});

describe("item row facts", () => {
  it("keeps draft rows focused on money, not track entry", () => {
    const facts = itemRowFacts("draft", item({ status: "ordered", weightsG: [] }), false);
    expect(facts.showTracks).toBe(false);
    expect(facts.showTrackWeights).toBe(false);
    expect(facts.compactWeight).toBeNull();
    expect(facts.badge).toBeNull();
    expect(facts.canPay).toBe(true);
    expect(facts.showTracksComplete).toBe(false);
    expect(facts.showLost).toBe(false);
  });

  it("keeps shipped rows read-only for tracks and focused on receipt", () => {
    const facts = itemRowFacts("shipped", item({ status: "shipped", weightsG: [] }), false);
    expect(facts.showTracks).toBe(false);
    expect(facts.showTrackWeights).toBe(false);
    expect(facts.compactWeight).toBeNull();
    expect(facts.badge).toBeNull();
    expect(facts.showTracksComplete).toBe(false);
    expect(facts.showLost).toBe(true);
  });

  it("shows per-track weight after receiving and no normal-status badge", () => {
    const facts = itemRowFacts("received", item(), false);
    expect(facts.showTracks).toBe(true);
    expect(facts.showTrackWeights).toBe(true);
    expect(facts.compactWeight).toBeNull();
    expect(facts.badge).toBeNull();
    expect(facts.showTracksComplete).toBe(false);
    expect(facts.showLost).toBe(true);
  });

  it("collapses tracks into one weight line once done", () => {
    const facts = itemRowFacts("done", item({ weightsG: [120, 80] }), false);
    expect(facts.showTracks).toBe(false);
    expect(facts.showTrackWeights).toBe(false);
    expect(facts.compactWeight).toBe("вес 200 г");
    expect(facts.canPay).toBe(true);
    expect(facts.showTracksComplete).toBe(false);
    expect(facts.showLost).toBe(false);
  });

  it("says when the done weight is unknown", () => {
    expect(itemRowFacts("done", item({ weightsG: [] }), false).compactWeight).toBe("вес не задан");
  });

  it("keeps the lost badge and drops weight copy", () => {
    const facts = itemRowFacts("received", item({ status: "lost" }), false);
    expect(facts.badge).toEqual({ label: "Потерян", class: "bad" });
    expect(facts.showTrackWeights).toBe(false);
    expect(itemRowFacts("done", item({ status: "lost" }), false).compactWeight).toBeNull();
  });

  it("keeps self items static but paid", () => {
    expect(itemRowFacts("draft", item(), true).canPay).toBe(false);
  });

  it("owns every stage action a row renders", () => {
    const draft = itemRowFacts("draft", item({ status: "ordered", trackNumbers: [] }), false);
    expect(draft).toMatchObject({
      canEdit: true,
      canMove: true,
      canDelete: true,
      canAddTrack: false,
      showNoTracksHint: false,
      defaultItemStep: "main",
    });

    const shipped = itemRowFacts("shipped", item({ status: "shipped" }), false);
    expect(shipped).toMatchObject({
      canEdit: true,
      canMove: false,
      canDelete: false,
      canAddTrack: false,
      showNoTracksHint: false,
      defaultItemStep: "main",
    });

    const received = itemRowFacts("received", item({ status: "shipped" }), false);
    expect(received).toMatchObject({
      showTracks: true,
      canAddTrack: false,
      showNoTracksHint: false,
      defaultItemStep: "weights",
    });

    const done = itemRowFacts("done", item(), false);
    expect(done).toMatchObject({
      canEdit: false,
      canMove: false,
      canDelete: false,
      canAddTrack: false,
      showNoTracksHint: false,
      defaultItemStep: "main",
    });
  });

  it("gates readiness flags by the parcel stage", () => {
    const flags = { unconfirmed: true, missingWeight: true };
    expect(itemRowFacts("draft", item(), false, flags)).toMatchObject({
      needsTrackConfirmation: false,
      needsWeight: false,
    });
    expect(itemRowFacts("shipped", item(), false, flags)).toMatchObject({
      needsTrackConfirmation: false,
      needsWeight: false,
    });
    expect(itemRowFacts("received", item(), false, flags)).toMatchObject({
      needsTrackConfirmation: false,
      needsWeight: true,
    });
    expect(itemRowFacts("done", item(), false, flags)).toMatchObject({
      needsTrackConfirmation: false,
      needsWeight: false,
    });
  });

  it("owns the goods section's stage controls and default step", () => {
    expect(itemStageFacts("draft")).toEqual({
      defaultItemStep: "main",
      canAddItem: true,
      canFilterMissingTracks: false,
      canFilterMissingWeights: false,
    });
    expect(itemStageFacts("received")).toEqual({
      defaultItemStep: "weights",
      canAddItem: false,
      canFilterMissingTracks: false,
      canFilterMissingWeights: true,
    });
    expect(itemStageFacts("done")).toEqual({
      defaultItemStep: "main",
      canAddItem: false,
      canFilterMissingTracks: false,
      canFilterMissingWeights: false,
    });
  });
});
