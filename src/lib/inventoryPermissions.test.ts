import { describe, expect, it } from "vitest";
import { inventoryCapabilities } from "./inventoryPermissions";

describe("inventoryCapabilities", () => {
  it("grants the shop owner every inventory control", () => {
    expect(inventoryCapabilities("SHOP_OWNER", false)).toEqual({
      view: true,
      adjustStock: true,
      enable: true,
      manage: true,
    });
  });

  it("lets a permitted staff view, adjust stock and enable but not manage", () => {
    expect(inventoryCapabilities("STAFF", true)).toEqual({
      view: true,
      adjustStock: true,
      enable: true,
      manage: false,
    });
  });

  it("denies staff without the owner's inventory grant", () => {
    expect(inventoryCapabilities("STAFF", false)).toEqual({
      view: false,
      adjustStock: false,
      enable: false,
      manage: false,
    });
  });

  it("gives a super admin a read-only view", () => {
    expect(inventoryCapabilities("SUPER_ADMIN", true)).toEqual({
      view: true,
      adjustStock: false,
      enable: false,
      manage: false,
    });
    expect(inventoryCapabilities("SUPER_ADMIN", false)).toEqual({
      view: true,
      adjustStock: false,
      enable: false,
      manage: false,
    });
  });
});
