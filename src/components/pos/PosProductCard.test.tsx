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

  it("stays quiet when stock is healthy", () => {
    render(<PosProductCard product={product({ stockQuantity: 50 })} onAdd={vi.fn()} />);

    expect(screen.queryByText(/left/)).not.toBeInTheDocument();
    expect(screen.getByText("₹40")).toBeInTheDocument();
  });

  it("shows a low-stock pill with the remaining count", () => {
    render(<PosProductCard product={product({ stockQuantity: 8 })} onAdd={vi.fn()} />);

    expect(screen.getByText("8 left")).toBeInTheDocument();
  });

  it("formats loose stock and the per-kg rate", () => {
    render(
      <PosProductCard
        product={product({ is_loose: true, price: undefined, rate_per_kg: 120, stockQuantity: 8.5, unit: "kg" })}
        onAdd={vi.fn()}
      />
    );

    expect(screen.getByText("per kg")).toBeInTheDocument();
    expect(screen.getByText("₹120")).toBeInTheDocument();
    expect(screen.getByText("8.5 kg left")).toBeInTheDocument();
  });

  it("keeps the full name available when the tile truncates it", () => {
    render(<PosProductCard product={product({ name: "Baby Lotion - FreshFarm" })} onAdd={vi.fn()} />);

    expect(screen.getByRole("button")).toHaveAttribute("title", "Baby Lotion - FreshFarm");
  });
});
