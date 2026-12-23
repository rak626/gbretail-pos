import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PosProductCard from "./PosProductCard";
import type { Product } from "@/types";

afterEach(cleanup);

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    name: "Sugar 1kg",
    is_loose: false,
    price: 40,
    costPrice: 30,
    category: "Staples",
    stockQuantity: 10,
    ...overrides,
  };
}

describe("PosProductCard", () => {
  it("renders a real button and adds on click", () => {
    const onAdd = vi.fn();
    render(<PosProductCard product={product()} onAdd={onAdd} />);

    const tile = screen.getByRole("button", { name: /sugar 1kg/i });
    expect(tile.tagName).toBe("BUTTON");

    fireEvent.click(tile);
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ id: "p1" }));
  });

  it("advertises the quick-add key", () => {
    render(<PosProductCard product={product()} onAdd={vi.fn()} quickKey={3} />);

    const tile = screen.getByRole("button");
    expect(tile).toHaveAttribute("aria-keyshortcuts", "3");
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("is disabled and does not add when out of stock", () => {
    const onAdd = vi.fn();
    render(<PosProductCard product={product({ stockQuantity: 0 })} onAdd={onAdd} />);

    const tile = screen.getByRole("button");
    expect(tile).toBeDisabled();

    fireEvent.click(tile);
    expect(onAdd).not.toHaveBeenCalled();
  });
});
