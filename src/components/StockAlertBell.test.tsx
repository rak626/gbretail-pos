import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { StockAlert } from "@/types";

const mocks = vi.hoisted(() => ({
  fetchStockAlerts: vi.fn(),
  markStockAlertRead: vi.fn(),
  usePathname: vi.fn(() => "/"),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchStockAlerts: mocks.fetchStockAlerts,
    markStockAlertRead: mocks.markStockAlertRead,
  };
});
vi.mock("next/navigation", () => ({ usePathname: mocks.usePathname }));

import { useAuthStore, type AuthUser } from "@/store/authStore";
import { useCatalogStore } from "@/store/catalogStore";
import StockAlertBell from "./StockAlertBell";

const ALERTS: StockAlert[] = [
  {
    id: "alert-1",
    shopId: "shop-1",
    shopProductId: "sp-1",
    nameSnapshot: "Atta",
    stockQuantity: 2,
    threshold: 10,
    unit: "kg",
    resolvedAt: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    read: false,
  },
  {
    id: "alert-2",
    shopId: "shop-1",
    shopProductId: "sp-2",
    nameSnapshot: "Rice",
    stockQuantity: 4,
    threshold: 12,
    unit: "kg",
    resolvedAt: null,
    createdAt: "2026-12-01T09:00:00.000Z",
    read: false,
  },
];

function setUser(role: AuthUser["role"], canManageInventory = false) {
  useAuthStore.setState({
    user: {
      id: "user-1",
      shopId: "shop-1",
      email: `${role.toLowerCase()}@shop.local`,
      name: "Test User",
      role,
      canManageInventory,
    },
  });
}

const bell = () => screen.getByRole("button", { name: /low stock alerts/i });

afterEach(cleanup);

beforeEach(() => {
  useCatalogStore.setState({ loaded: false, loading: false, isStale: false });
  mocks.usePathname.mockReturnValue("/");
  mocks.fetchStockAlerts.mockReset().mockResolvedValue({ alerts: ALERTS, unread: ALERTS.length });
  mocks.markStockAlertRead.mockReset().mockResolvedValue({ success: true });
});

describe("StockAlertBell", () => {
  it("renders for a shop owner with the endpoint's unread count and an Inventory link", async () => {
    setUser("SHOP_OWNER");
    render(<StockAlertBell />);

    expect(bell()).toBeInTheDocument();
    expect(await screen.findByText("2")).toBeInTheDocument();
    expect(mocks.fetchStockAlerts).toHaveBeenCalledTimes(1);

    fireEvent.click(bell());
    expect(await screen.findByRole("link", { name: "Inventory" })).toHaveAttribute("href", "/inventory");
  });

  it("renders for permitted staff with the Inventory link", async () => {
    setUser("STAFF", true);
    render(<StockAlertBell />);

    fireEvent.click(await screen.findByRole("button", { name: /low stock alerts/i }));
    expect(await screen.findByRole("link", { name: "Inventory" })).toBeInTheDocument();
  });

  it("shows alert text to staff without inventory rights but no Inventory link", async () => {
    setUser("STAFF", false);
    render(<StockAlertBell />);

    fireEvent.click(await screen.findByRole("button", { name: /low stock alerts/i }));

    expect(await screen.findByText("Atta")).toBeInTheDocument();
    expect(screen.getByText("Rice")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Inventory" })).not.toBeInTheDocument();
  });

  it("marks all shown alerts read on open and clears the unread badge", async () => {
    setUser("SHOP_OWNER");
    render(<StockAlertBell />);

    fireEvent.click(await screen.findByRole("button", { name: /low stock alerts/i }));

    await waitFor(() => expect(mocks.markStockAlertRead).toHaveBeenCalledTimes(2));
    expect(mocks.markStockAlertRead).toHaveBeenCalledWith("alert-1");
    expect(mocks.markStockAlertRead).toHaveBeenCalledWith("alert-2");
    await waitFor(() => expect(screen.queryByText("2")).not.toBeInTheDocument());
  });

  it("renders nothing for SUPER_ADMIN and never fetches shop alerts", () => {
    setUser("SUPER_ADMIN");
    const { container } = render(<StockAlertBell />);

    expect(container).toBeEmptyDOMElement();
    expect(mocks.fetchStockAlerts).not.toHaveBeenCalled();
  });

  it("refetches on navigation and after a stock mutation", async () => {
    setUser("SHOP_OWNER");
    const { rerender } = render(<StockAlertBell />);
    expect(await screen.findByText("2")).toBeInTheDocument();
    expect(mocks.fetchStockAlerts).toHaveBeenCalledTimes(1);

    mocks.usePathname.mockReturnValue("/orders");
    rerender(<StockAlertBell />);
    await waitFor(() => expect(mocks.fetchStockAlerts).toHaveBeenCalledTimes(2));

    act(() => useCatalogStore.getState().invalidate());
    await waitFor(() => expect(mocks.fetchStockAlerts).toHaveBeenCalledTimes(3));
  });
});
