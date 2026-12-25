import { showToast } from "@/components/toast";
import { useCartStore } from "@/store/cartStore";

/** Removes one line and offers Undo for the next few seconds. */
export function removeItemWithUndo(index: number): void {
  const store = useCartStore.getState();
  const item = store.items[index];
  if (!item) return;
  store.removeItem(index);
  showToast({
    title: `Removed ${item.name}`,
    category: "success",
    durationMs: 6_000,
    action: { label: "Undo", onClick: () => useCartStore.getState().restoreItem(item, index) },
  });
}

/** Clears the bill and offers Undo for the next few seconds. */
export function clearCartWithUndo(): void {
  const store = useCartStore.getState();
  if (store.items.length === 0) return;
  store.clearCart();
  showToast({
    title: "Cart cleared",
    description: "Items, discount and customer were removed.",
    category: "success",
    durationMs: 8_000,
    action: { label: "Undo", onClick: () => useCartStore.getState().undoClear() },
  });
}
