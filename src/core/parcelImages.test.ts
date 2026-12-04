// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  PARCEL_IMAGE_MAX_BYTES,
  isAllowedParcelImage,
  removeParcelImage,
  signedParcelImageUrl,
  uploadParcelImage,
} from "./parcelImages";

function image(name = "order.png", type = "image/png", bytes = 4): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

describe("parcelImages", () => {
  beforeEach(() => {
    sessionStorage.clear();
    sessionStorage.setItem("pindo-e2e-session", "1");
  });

  it("accepts only supported image types", () => {
    expect(isAllowedParcelImage(image())).toBe(true);
    expect(isAllowedParcelImage(image("order.pdf", "application/pdf"))).toBe(false);
    expect(isAllowedParcelImage(image("order.jpg", "image/jpeg"))).toBe(true);
  });

  it("keeps test-mode images in the browser instead of Storage", async () => {
    const path = await uploadParcelImage(7, image());
    expect(path).toMatch(/^parcel-7\//);

    const url = await signedParcelImageUrl(path);
    expect(url).toMatch(/^data:image\/png;base64,/);

    await removeParcelImage(path);
    expect(await signedParcelImageUrl(path)).toBeNull();
  });

  it("rejects files over the size limit", async () => {
    const oversized = image("order.png", "image/png", PARCEL_IMAGE_MAX_BYTES + 1);
    await expect(uploadParcelImage(7, oversized)).rejects.toThrow("слишком большой");
  });
});
