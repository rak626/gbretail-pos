import { describe, expect, it } from "vitest";
import { isEditableTarget, isRemoveFromBillShortcut } from "./customerShortcuts";

describe("customer bill shortcuts", () => {
  it("matches Shift+Delete only", () => {
    expect(isRemoveFromBillShortcut({ key: "Delete", shiftKey: true })).toBe(true);
    expect(isRemoveFromBillShortcut({ key: "Delete", shiftKey: false })).toBe(false);
    expect(isRemoveFromBillShortcut({ key: "Backspace", shiftKey: true })).toBe(false);
  });

  it("ignores editable targets", () => {
    for (const tag of ["input", "textarea", "select"]) {
      expect(isEditableTarget(document.createElement(tag))).toBe(true);
    }
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    expect(isEditableTarget(editable)).toBe(true);
    expect(isEditableTarget(document.createElement("button"))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});
