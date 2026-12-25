import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import LooseItemModal from "./LooseItemModal";
import { useCartStore } from "@/store/cartStore";
import type { CartItem, Product } from "@/types";

const product = {
  id: "p1",
  name: "Apples - FreshFarm",
  price: 100,
  rate_per_kg: 100,
  unit: "kg",
  is_loose: true,
  category: "Fruit",
  preset_weights: [],
  preset_prices: [],
} as unknown as Product;

const looseItem: CartItem = {
  productId: "p1",
  name: "Apples - FreshFarm",
  price: 100,
  unit: "kg",
  quantity: 0,
  weight: 0.5,
  lineTotal: 50,
  isCustom: false,
  is_loose: true,
};

function openAddMode() {
  useCartStore.setState({
    items: [],
    looseItemModalOpen: true,
    looseProduct: product,
    editingLooseIndex: null,
    activeModal: "loose",
  });
  render(<LooseItemModal />);
}

function openEditMode() {
  useCartStore.setState({
    items: [looseItem],
    looseItemModalOpen: true,
    looseProduct: product,
    editingLooseIndex: 0,
    activeModal: "loose",
  });
  render(<LooseItemModal />);
}

afterEach(() => {
  cleanup();
  useCartStore.setState({
    items: [],
    looseItemModalOpen: false,
    looseProduct: null,
    editingLooseIndex: null,
    activeModal: null,
  });
});

describe("LooseItemModal keyboard driving", () => {
  it("advances kg → grams → amount with Enter", () => {
    openAddMode();

    fireEvent.keyDown(screen.getByLabelText(/Kilos/), { key: "Enter" });
    expect(screen.getByLabelText(/Grams/)).toHaveFocus();

    fireEvent.keyDown(screen.getByLabelText(/Grams/), { key: "Enter" });
    expect(screen.getByLabelText(/Target Amount/)).toHaveFocus();
  });

  it("digit keys pick weight presets and focus the chip", () => {
    openAddMode();

    fireEvent.keyDown(screen.getByText("100g"), { code: "Digit3" });

    expect(screen.getByText("250g")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText(/Grams/)).toHaveValue("250");
    expect(screen.getByText("250g")).toHaveFocus();
  });

  it("Shift+digit picks a rupee preset", () => {
    openAddMode();

    fireEvent.keyDown(screen.getByText("100g"), { code: "Digit2", shiftKey: true });

    // ₹20 at ₹100/kg converts to 200 g.
    expect(screen.getByRole("button", { name: "₹20.00" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText(/Grams/)).toHaveValue("200");
  });

  it("arrow keys move across weight chips", () => {
    openAddMode();
    const first = screen.getByText("100g");

    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });

    expect(screen.getByText("200g")).toHaveFocus();
  });

  it("Enter in the amount field adds the loose line", () => {
    openAddMode();

    fireEvent.change(screen.getByLabelText(/Grams/), { target: { value: "500" } });
    fireEvent.keyDown(screen.getByLabelText(/Target Amount/), { key: "Enter" });

    expect(useCartStore.getState().items).toHaveLength(1);
    expect(useCartStore.getState().items[0]?.weight).toBe(0.5);
  });

  it("Delete removes the line in edit mode", () => {
    openEditMode();

    fireEvent.keyDown(screen.getByText("500g"), { key: "Delete" });

    expect(useCartStore.getState().items).toHaveLength(0);
  });
});
