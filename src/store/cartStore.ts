import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product, CartItem, Order } from "@/types";
import { PRODUCT } from "@/config/constants";
import { round2, roundBillTotal } from "@/lib/receipt/tax";

export type { CartItem } from "@/types";

/** Last line added, for scan feedback (beep/flash/aria-live). Not persisted. */
export type LastAdded = {
  seq: number;
  index: number;
  name: string;
  quantity?: number;
  weight?: number;
};

type ClearedSnapshot = {
  items: CartItem[];
  discount: number;
  currentCustomer: CartState["currentCustomer"];
  pickupOrder: PickupOrder | null;
};

/**
 * Add a line, folding it into an existing line for the same SKU.
 * Loose (weight-priced) and custom lines always stay separate.
 * Returns the resulting list and the index of the added/merged line.
 */
function mergeAddedItem(items: CartItem[], item: CartItem): { items: CartItem[]; index: number } {
  if (item.isCustom || !item.productId || item.weight != null) {
    return { items: [...items, item], index: items.length };
  }
  const index = items.findIndex(
    (existing) =>
      !existing.isCustom &&
      existing.productId === item.productId &&
      existing.price === item.price &&
      existing.weight == null
  );
  const existing = index === -1 ? undefined : items[index];
  if (!existing) return { items: [...items, item], index: items.length };
  const merged = [...items];
  const quantity = (existing.quantity ?? 1) + (item.quantity ?? 1);
  merged[index] = { ...existing, quantity, lineTotal: round2(existing.price * quantity) };
  return { items: merged, index };
}

/** An online pickup order loaded for counter settlement — cart shows its frozen snapshot. */
export type PickupOrder = {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
};

interface CartState {
  items: CartItem[];
  discount: number;
  heldOrders: CartItem[][];
  currentCustomer: { id: string; name: string; phone: string; balance: number; createdAt: number; updatedAt: number } | null;
  isOffline: boolean;
  searchQuery: string;
  activeCategory: string;
  looseItemModalOpen: boolean;
  looseProduct: Product | null;
  editingLooseIndex: number | null;
  customItemModalOpen: boolean;
  paymentModalOpen: boolean;
  addCustomerModalOpen: boolean;
  printReceipt: boolean;
  activeModal: string | null;
  hasHydrated: boolean;
  productFreq: Record<string, number>;
  recentIds: string[];
  pickupOrder: PickupOrder | null;
  /** Snapshot of the last cleared bill, for the Undo toast. Not persisted. */
  lastCleared: ClearedSnapshot | null;
  /** Last line added, for scan feedback. Not persisted. */
  lastAdded: LastAdded;

  addItem: (item: CartItem) => void;
  removeItem: (index: number) => void;
  /** Re-insert a removed line at its original index (Undo toast). */
  restoreItem: (item: CartItem, index: number) => void;
  updateQty: (index: number, qty: number) => void;
  updateWeight: (index: number, weight: number) => void;
  applyDiscount: (amount: number) => void;
  clearCart: () => void;
  undoClear: () => void;
  holdOrder: () => void;
  resumeOrder: (items: CartItem[]) => void;
  resumeOrderByIndex: (index: number) => void;
  discardHeldOrder: (index: number) => void;
  clearHeldOrders: () => void;
  setCurrentCustomer: (customer: CartState["currentCustomer"]) => void;
  setOffline: (offline: boolean) => void;
  setSearchQuery: (query: string) => void;
  setActiveCategory: (category: string) => void;
  openLooseModal: (product: Product) => void;
  openLooseEditModal: (index: number) => void;
  closeLooseModal: () => void;
  openCustomModal: () => void;
  closeCustomModal: () => void;
  openPaymentModal: () => void;
  closePaymentModal: () => void;
  openAddCustomerModal: () => void;
  closeAddCustomerModal: () => void;
  calculateGrandTotal: () => number;
  setHasHydrated: (v: boolean) => void;
  recordRecentOnSale: () => void;
  /**
   * Load an online pickup order's frozen snapshot into the cart.
   * Only from an empty cart — returns false if items are already present.
   */
  loadPickupOrder: (order: Order) => boolean;
  unloadPickupOrder: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      discount: 0,
      heldOrders: [],
      currentCustomer: null,
      isOffline: false,
      searchQuery: "",
      activeCategory: "All",
      looseItemModalOpen: false,
      looseProduct: null,
      editingLooseIndex: null,
      customItemModalOpen: false,
      paymentModalOpen: false,
      addCustomerModalOpen: false,
      printReceipt: false,
      activeModal: null,
      hasHydrated: false,
      productFreq: {},
      recentIds: [],
      pickupOrder: null,
      lastCleared: null,
      lastAdded: { seq: 0, index: -1, name: "" },

      addItem: (item) =>
        set((state) => {
          const id = item.productId;
          let nextFreq = state.productFreq;
          if (id) {
            nextFreq = { ...state.productFreq, [id]: (state.productFreq[id] || 0) + 1 };
            // Cap freq map to prevent unbounded localStorage growth
            if (Object.keys(nextFreq).length > PRODUCT.MAX_FREQ_KEYS) {
              const entries = Object.entries(nextFreq).sort((a, b) => b[1] - a[1]);
              nextFreq = Object.fromEntries(entries.slice(0, PRODUCT.MAX_FREQ_KEYS));
            }
          }
          const { items, index } = mergeAddedItem(state.items, item);
          const line = items[index];
          return {
            items,
            lastAdded: {
              seq: state.lastAdded.seq + 1,
              index,
              name: line?.name ?? item.name,
              quantity: line?.quantity,
              weight: line?.weight,
            },
            productFreq: nextFreq,
            lastCleared: null,
            activeModal: null,
            looseItemModalOpen: false,
            customItemModalOpen: false,
            paymentModalOpen: false,
            addCustomerModalOpen: false,
            printReceipt: false,
          };
        }),

      removeItem: (index) =>
        set((state) => ({
          items: state.items.filter((_, i) => i !== index),
        })),

      restoreItem: (item, index) =>
        set((state) => {
          const items = [...state.items];
          items.splice(Math.min(Math.max(index, 0), items.length), 0, item);
          return { items };
        }),

      updateQty: (index, qty) =>
        set((state) => {
          // Auto-remove when qty <= 0 — prevents ghost 0-qty items
          if (qty <= 0) {
            return { items: state.items.filter((_, i) => i !== index) };
          }
          const items = [...state.items];
          if (items[index]) {
            items[index] = {
              ...items[index],
              quantity: qty,
              weight: undefined,
              lineTotal: round2(items[index].price * qty),
            };
          }
          return { items };
        }),

      updateWeight: (index, weight) =>
        set((state) => {
          // Guard 0/negative weight → remove
          if (weight <= 0) {
            return { items: state.items.filter((_, i) => i !== index) };
          }
          const items = [...state.items];
          if (items[index]) {
            const rate = items[index].price;
            // Guard divide safety: rate must be >0
            if (rate <= 0) return { items };
            items[index] = {
              ...items[index],
              weight,
              quantity: 0,
              lineTotal: round2(weight * rate),
            };
          }
          return { items };
        }),

      applyDiscount: (amount) => set({ discount: amount }),

      clearCart: () =>
        set((state) => ({
          lastCleared:
            state.items.length > 0
              ? { items: state.items, discount: state.discount, currentCustomer: state.currentCustomer, pickupOrder: state.pickupOrder }
              : state.lastCleared,
          items: [],
          discount: 0,
          currentCustomer: null,
          pickupOrder: null,
          activeModal: null,
          looseItemModalOpen: false,
          customItemModalOpen: false,
          paymentModalOpen: false,
          addCustomerModalOpen: false,
          printReceipt: false,
        })),

      undoClear: () =>
        set((state) => {
          if (!state.lastCleared) return {};
          const { items, discount, currentCustomer, pickupOrder } = state.lastCleared;
          return { items, discount, currentCustomer, pickupOrder, lastCleared: null };
        }),

      holdOrder: () =>
        set((state) => {
          // Empty cart → no-op. Callers open the held list instead of parking [].
          if (state.items.length === 0) return {};
          return {
            heldOrders: [...state.heldOrders, state.items],
            lastCleared: null,
            items: [],
            discount: 0,
            currentCustomer: null,
            activeModal: null,
            looseItemModalOpen: false,
            customItemModalOpen: false,
            paymentModalOpen: false,
            addCustomerModalOpen: false,
            printReceipt: false,
          };
        }),

      resumeOrder: (items) =>
        set((state) => {
          // Legacy: called with items array — find by reference, fallback to index param
          const idx = state.heldOrders.indexOf(items);
          if (idx === -1) {
            // If not found (new array copy), do not mutate heldOrders — just append items
            return { items: [...state.items, ...items] };
          }
          return {
            items: [...state.items, ...items],
            heldOrders: state.heldOrders.filter((_, i) => i !== idx),
          };
        }),
      // Preferred: resume by index (avoids reference equality bug)
      resumeOrderByIndex: (index: number) =>
        set((state) => {
          const held = state.heldOrders[index];
          if (!held) return {};
          // Empty parks can never be resumed — just drop them.
          if (held.length === 0) {
            return { heldOrders: state.heldOrders.filter((_, i) => i !== index) };
          }
          return {
            items: [...state.items, ...held],
            heldOrders: state.heldOrders.filter((_, i) => i !== index),
          };
        }),
      discardHeldOrder: (index: number) =>
        set((state) => ({
          heldOrders: state.heldOrders.filter((_, i) => i !== index),
        })),
      clearHeldOrders: () => set({ heldOrders: [] }),

      setCurrentCustomer: (customer) => set({ currentCustomer: customer }),
      setOffline: (offline) => set({ isOffline: offline }),
      setSearchQuery: (query) => set({ searchQuery: query }),
      setActiveCategory: (category) => set({ activeCategory: category }),

      openLooseModal: (product) =>
        set({ looseItemModalOpen: true, looseProduct: product, editingLooseIndex: null, activeModal: "loose" }),
      openLooseEditModal: (index) =>
        set((state) => {
          const item = state.items[index];
          if (!item) return {};
          // reconstruct a Product-like object from cart item for editing
          const prod: Product = {
            id: item.productId || `edit-${index}`,
            name: item.name,
            is_loose: true,
            rate_per_kg: item.price,
            price: item.price,
            costPrice: item.costPrice ?? 0,
            category: item.category || "Loose Items",
            preset_weights: item.preset_weights,
            preset_prices: item.preset_prices,
          } as Product;
          // store weight in looseProduct + index for edit mode
          return { looseItemModalOpen: true, looseProduct: prod, editingLooseIndex: index, activeModal: "loose" };
        }),
      closeLooseModal: () =>
        set({ looseItemModalOpen: false, looseProduct: null, editingLooseIndex: null, activeModal: null }),

      openCustomModal: () =>
        set({ customItemModalOpen: true, activeModal: "custom" }),
      closeCustomModal: () =>
        set({ customItemModalOpen: false, activeModal: null }),

      openPaymentModal: () => set({ paymentModalOpen: true }),
      closePaymentModal: () => set({ paymentModalOpen: false }),

      openAddCustomerModal: () => set({ addCustomerModalOpen: true, activeModal: "addCustomer" }),
      closeAddCustomerModal: () => set({ addCustomerModalOpen: false, activeModal: null }),

      calculateGrandTotal: () => {
        const state = get();
        const subtotal = state.items.reduce((sum, item) => sum + item.lineTotal, 0);
        const net = Math.max(0, subtotal - state.discount);
        // Pickup settlement pays the frozen online total — never re-round it.
        return state.pickupOrder ? net : roundBillTotal(net);
      },
      setHasHydrated: (v) => set({ hasHydrated: v }),
      recordRecentOnSale: () =>
        set((state) => {
          let recent = [...state.recentIds];
          for (const item of state.items) {
            const id = item.productId;
            if (!id) continue;
            recent = [id, ...recent.filter((r) => r !== id)];
          }
          return { recentIds: recent.slice(0, PRODUCT.MAX_RECENT) };
        }),
      loadPickupOrder: (order) => {
        const state = get();
        if (state.items.length > 0) return false;
        const items: CartItem[] = (order.items ?? []).map((it) => ({
          productId: it.shopProductId ?? undefined,
          name: it.name,
          price: it.price,
          unit: it.unit || "pcs",
          quantity: it.quantity ?? undefined,
          weight: it.weight ?? undefined,
          lineTotal: it.lineTotal,
          isCustom: false,
          costPrice: it.costPrice ?? 0,
          category: it.category ?? undefined,
          is_loose: it.weight != null && Number(it.weight) > 0,
        }));
        if (items.length === 0) return false;
        const cust = (order as unknown as { customer?: { id: string; name: string; phone: string | null } | null }).customer;
        set({
          items,
          discount: 0,
          currentCustomer: cust ? { id: cust.id, name: cust.name, phone: cust.phone ?? "", balance: 0, createdAt: Date.now(), updatedAt: Date.now() } : null,
          pickupOrder: {
            id: order.id,
            orderNumber: order.orderNumber ?? order.id,
            status: order.status,
            total: order.total,
          },
          activeModal: null,
          looseItemModalOpen: false,
          customItemModalOpen: false,
          addCustomerModalOpen: false,
          printReceipt: false,
        });
        return true;
      },
      unloadPickupOrder: () =>
        set({
          items: [],
          discount: 0,
          currentCustomer: null,
          pickupOrder: null,
        }),
    }),
    {
      name: "gbretail-cart",
      partialize: (state) => ({
        items: state.items,
        discount: state.discount,
        heldOrders: state.heldOrders,
        currentCustomer: state.currentCustomer,
        productFreq: state.productFreq,
        recentIds: state.recentIds,
        pickupOrder: state.pickupOrder,
      }),
      // Empty bills can never be held — drop legacy [] parks on load.
      merge: (persisted, current) => {
        const p = (persisted as Partial<CartState>) ?? {};
        const held = Array.isArray(p.heldOrders)
          ? (p.heldOrders as CartItem[][]).filter((h) => Array.isArray(h) && h.length > 0)
          : current.heldOrders;
        return { ...current, ...(p as object), heldOrders: held } as CartState;
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

export function initializeOfflineDetection(): () => void {
  // Delegates to the shared heartbeat store (browser events alone can't see
  // router/ISP outages). Keeps the cart's offline flag in sync with the header dot.
  // Dynamic import avoids a module cycle (onlineStore mirrors into cartStore).
  let stop: (() => void) | null = null;
  import("@/store/onlineStore").then((m) => {
    m.useOnlineStore.getState().start();
    stop = () => m.useOnlineStore.getState().stop();
  });
  // Return cleanup for useEffect
  return () => {
    if (stop) stop();
  };
}

// Selectors — prefer these over subscribing to entire store to avoid rerenders
export const selectCartItems = (s: CartState) => s.items;
export const selectCartCount = (s: CartState) => s.items.length;
export const selectGrandTotal = (s: CartState) => {
  const subtotal = s.items.reduce((sum, it) => sum + it.lineTotal, 0);
  return Math.max(0, subtotal - s.discount);
};
export const selectHeldOrders = (s: CartState) => s.heldOrders;
