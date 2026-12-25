/** Shift+Delete detaches the customer from the current bill (not a record delete). */
export function isRemoveFromBillShortcut(e: { key: string; shiftKey: boolean }): boolean {
  return e.shiftKey && e.key === "Delete";
}

/** True while focus is in a field where Delete should edit text, not trigger actions. */
export function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable === true ||
    el.getAttribute("contenteditable") === "true"
  );
}
