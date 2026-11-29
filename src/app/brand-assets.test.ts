import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";

const root = process.cwd();
const asset = (relative: string) => path.join(root, relative);

async function metadata(relative: string) {
  expect(existsSync(asset(relative))).toBe(true);
  return sharp(readFileSync(asset(relative))).metadata();
}

describe("GB Retail brand assets", () => {
  it("ships decodable primary and POS icon webp assets", async () => {
    const primary = await metadata("public/brand/primary.webp");
    const icon = await metadata("public/brand/pos-icon.webp");

    expect(primary.format).toBe("webp");
    expect(icon.format).toBe("webp");
    expect(icon.width!).toBeGreaterThanOrEqual(512);
    expect(icon.height!).toBeGreaterThanOrEqual(512);
  });

  it("ships a true 1-bit monochrome POS mark for thermal receipts", async () => {
    const mono = await metadata("public/brand/pos-icon-mono.png");

    expect(mono.format).toBe("png");
    expect(mono.space).toBe("b-w");
    expect(mono.channels).toBe(1);
    expect(mono.hasAlpha).toBe(false);
  });

  it("ships app icons at the sizes Next expects", async () => {
    const icon = await metadata("src/app/icon.png");
    const apple = await metadata("src/app/apple-icon.png");

    expect([icon.width, icon.height]).toEqual([32, 32]);
    expect([apple.width, apple.height]).toEqual([180, 180]);
  });
});
