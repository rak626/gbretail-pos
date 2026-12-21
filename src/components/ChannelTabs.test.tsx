import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  usePathname: vi.fn(() => "/orders/offline"),
}));

vi.mock("next/navigation", () => ({ usePathname: mocks.usePathname }));

import { useAuthStore, type AuthUser } from "@/store/authStore";
import ChannelTabs from "./ChannelTabs";

const TABS = [
  { href: "/orders/offline", label: "Offline" },
  { href: "/orders/online", label: "Online" },
];

function setUser(role: AuthUser["role"]) {
  useAuthStore.setState({
    user: {
      id: "user-1",
      shopId: role.startsWith("ONLINE") || role === "SUPER_ADMIN" ? null : "shop-1",
      email: `${role.toLowerCase()}@gbretail.local`,
      name: "Test User",
      role,
    },
  });
}

afterEach(cleanup);

beforeEach(() => {
  mocks.usePathname.mockReturnValue("/orders/offline");
});

describe("ChannelTabs", () => {
  it("shows both channels for SUPER_ADMIN", () => {
    setUser("SUPER_ADMIN");
    render(<ChannelTabs tabs={TABS} />);

    expect(screen.getByRole("link", { name: "Offline" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Online" })).toBeInTheDocument();
  });

  it.each(["SHOP_OWNER", "STAFF", "ONLINE_OWNER", "ONLINE_STAFF"])("renders nothing for %s", (role) => {
    setUser(role);
    const { container } = render(<ChannelTabs tabs={TABS} />);

    expect(container).toBeEmptyDOMElement();
  });
});
