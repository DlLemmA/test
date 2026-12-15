// @vitest-environment jsdom
import { createApp, h, nextTick } from "vue";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import TrackCombobox from "./TrackCombobox.vue";
import type { TrackOption } from "../useReceivingFlow";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn<Element["scrollIntoView"]>();
});

const OPTIONS: TrackOption[] = [
  {
    key: "20:0",
    track: "TRACK-1",
    title: "Товар 20",
    detail: "Катя · трек 1/2",
    search: "TRACK-1 TRACK1 Товар 20 Катя",
  },
  {
    key: "20:1",
    track: "TRACK-2",
    title: "Товар 20",
    detail: "Катя · трек 2/2",
    search: "TRACK-2 TRACK2 Товар 20 Катя",
  },
];

function mount() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const selected = vi.fn<(option: TrackOption) => void>();
  const submitted = vi.fn<(query: string) => void>();
  const app = createApp({
    render: () =>
      h(TrackCombobox, {
        options: OPTIONS,
        inputId: "track",
        onSelect: selected,
        onSubmit: submitted,
      }),
  });
  app.mount(host);
  return {
    host,
    selected,
    submitted,
    input: host.querySelector<HTMLInputElement>("#track")!,
    stop: () => {
      app.unmount();
      host.remove();
    },
  };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("TrackCombobox", () => {
  it("opens on focus and emits the picked track", async () => {
    const { host, input, selected, stop } = mount();
    input.focus();
    await nextTick();

    await vi.waitFor(() => {
      expect(host.querySelector<HTMLElement>('[role="option"]')).not.toBeNull();
    });

    const option = [...host.querySelectorAll<HTMLElement>('[role="option"]')].find((element) =>
      element.textContent?.includes("TRACK-1"),
    );
    option!.click();
    await nextTick();

    expect(selected).toHaveBeenCalledOnce();
    expect(selected.mock.calls[0]![0]).toMatchObject({ key: "20:0", track: "TRACK-1" });
    stop();
  });

  it("filters by the normalized track and selects with Enter", async () => {
    const { host, input, selected, stop } = mount();
    input.focus();
    await nextTick();
    input.value = "track2";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() => {
      const options = [...host.querySelectorAll<HTMLElement>('[role="option"]')];
      expect(options).toHaveLength(1);
      expect(options[0]!.textContent).toContain("TRACK-2");
    });

    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
    );
    await nextTick();

    expect(selected).toHaveBeenCalledOnce();
    expect(selected.mock.calls[0]![0]).toMatchObject({ key: "20:1", track: "TRACK-2" });
    stop();
  });

  it("submits a typed query so the flow can report an unknown track", async () => {
    const { host, input, submitted, stop } = mount();
    input.focus();
    input.value = "missing";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    host
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));

    expect(submitted).toHaveBeenCalledWith("missing");
    stop();
  });
});
