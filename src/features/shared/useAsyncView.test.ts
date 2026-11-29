import { effectScope } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useAsyncView } from "./useAsyncView";

type Loader = () => Promise<string | null>;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function mount<T>(load: () => Promise<T | null>, onError = vi.fn<(error: unknown) => void>()) {
  const scope = effectScope();
  const view = scope.run(() => useAsyncView(load, onError))!;
  return { view, onError, stop: () => scope.stop() };
}

describe("useAsyncView", () => {
  it("shows the skeleton only on the first load", async () => {
    const first = deferred<string>();
    const { view, stop } = mount(() => first.promise);

    expect(view.phase.value).toBe("loading");
    view.reload();
    first.resolve("посылка");
    await vi.waitFor(() => expect(view.phase.value).toBe("ready"));

    expect(view.data.value).toBe("посылка");
    expect(view.refreshing.value).toBe(false);
    stop();
  });

  it("keeps ready data mounted during a quiet refresh", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const load = vi
      .fn<Loader>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { view, stop } = mount<string>(load);

    view.reload();
    first.resolve("до");
    await vi.waitFor(() => expect(view.phase.value).toBe("ready"));
    const mountedData = view.data.value;

    const pending = view.refresh();
    expect(view.phase.value).toBe("ready");
    expect(view.refreshing.value).toBe(true);
    expect(view.data.value).toBe(mountedData);

    second.resolve("после");
    await pending;
    expect(view.data.value).toBe("после");
    expect(view.phase.value).toBe("ready");
    expect(view.refreshing.value).toBe(false);
    stop();
  });

  it("keeps the progress bar up until every quiet load finishes", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const load = vi
      .fn<Loader>()
      .mockReturnValueOnce(Promise.resolve("старт"))
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { view, stop } = mount<string>(load);

    view.reload();
    await vi.waitFor(() => expect(view.phase.value).toBe("ready"));

    const one = view.refresh();
    const two = view.refresh();
    expect(view.refreshing.value).toBe(true);

    first.resolve("первая");
    await one;
    expect(view.refreshing.value).toBe(true);

    second.resolve("вторая");
    await two;
    expect(view.refreshing.value).toBe(false);
    stop();
  });

  it("reports errors and retries through a full load", async () => {
    const load = vi.fn<Loader>().mockRejectedValueOnce(new Error("сеть недоступна"));
    const { view, onError, stop } = mount<string>(load);

    view.reload();
    await vi.waitFor(() => expect(view.phase.value).toBe("error"));
    expect(onError).toHaveBeenCalledOnce();

    load.mockResolvedValueOnce("после повтора");
    const retry = view.refresh();
    expect(view.phase.value).toBe("loading");
    await retry;
    expect(view.phase.value).toBe("ready");
    expect(view.data.value).toBe("после повтора");
    stop();
  });
});
