import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AddCustomerDialog from "./AddCustomerDialog";
import { useCartStore } from "@/store/cartStore";
import { fetchCustomers, updateCustomer } from "@/lib/api";
import type { Customer } from "@/db/database";

vi.mock("@/lib/api", () => ({
  fetchCustomers: vi.fn(),
  createCustomer: vi.fn(),
  updateCustomer: vi.fn(),
}));

const mockFetchCustomers = vi.mocked(fetchCustomers);
const mockUpdateCustomer = vi.mocked(updateCustomer);

function customer(over: Partial<Customer> = {}): Customer {
  return {
    id: "c1",
    name: "Ramesh Kumar",
    phone: "9876543210",
    balance: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...over,
  };
}

const ramesh = customer();
const suresh = customer({ id: "c2", name: "Suresh Patel", phone: "9123456789" });

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  mockFetchCustomers.mockResolvedValue([ramesh, suresh]);
  useCartStore.setState({ addCustomerModalOpen: false, currentCustomer: null });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

/** Open the dialog and let the recent-customers fetch settle. */
async function openDialog(customerOnBill: Customer | null = null) {
  act(() => {
    useCartStore.setState({
      addCustomerModalOpen: true,
      currentCustomer: customerOnBill
        ? { ...customerOnBill, phone: customerOnBill.phone ?? "", createdAt: 1, updatedAt: 1 }
        : null,
    });
  });
  render(<AddCustomerDialog />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 120));
  });
  return {
    nameInput: screen.getByPlaceholderText("e.g., Ramesh Kumar"),
    phoneInput: screen.getByPlaceholderText("10-digit mobile number"),
  };
}

describe("AddCustomerDialog keyboard shortcuts", () => {
  it("opens the list with an arrow and selects the highlighted customer on Enter", async () => {
    const { nameInput } = await openDialog();

    fireEvent.keyDown(nameInput, { key: "ArrowDown" });
    await screen.findByText("Ramesh Kumar");
    fireEvent.keyDown(nameInput, { key: "ArrowDown" });
    fireEvent.keyDown(nameInput, { key: "Enter" });

    await waitFor(() => expect(useCartStore.getState().addCustomerModalOpen).toBe(false));
    expect(useCartStore.getState().currentCustomer).toMatchObject({ id: "c2", name: "Suresh Patel", phone: "9123456789" });
  });

  it("toggles the dialog closed with F3", async () => {
    const { nameInput } = await openDialog();

    fireEvent.keyDown(nameInput, { key: "F3" });

    await waitFor(() => expect(useCartStore.getState().addCustomerModalOpen).toBe(false));
  });

  it("closes the dropdown on the first Escape and the dialog on the second", async () => {
    const { nameInput } = await openDialog();

    fireEvent.keyDown(nameInput, { key: "ArrowDown" });
    await screen.findByText("Ramesh Kumar");

    fireEvent.keyDown(nameInput, { key: "Escape" });
    expect(screen.queryByText("Ramesh Kumar")).not.toBeInTheDocument();
    expect(useCartStore.getState().addCustomerModalOpen).toBe(true);

    fireEvent.keyDown(nameInput, { key: "Escape" });
    await waitFor(() => expect(useCartStore.getState().addCustomerModalOpen).toBe(false));
  });

  it("prefills the customer on the bill and updates their phone instead of creating a duplicate", async () => {
    mockUpdateCustomer.mockResolvedValue(customer({ phone: "9000000000" }));
    const { nameInput, phoneInput } = await openDialog(ramesh);

    expect(nameInput).toHaveValue("Ramesh Kumar");
    expect(phoneInput).toHaveValue("9876543210");

    fireEvent.change(phoneInput, { target: { value: "9000000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() => expect(mockUpdateCustomer).toHaveBeenCalledWith("c1", { phone: "9000000000" }));
    await waitFor(() => expect(useCartStore.getState().addCustomerModalOpen).toBe(false));
    expect(useCartStore.getState().currentCustomer).toMatchObject({ id: "c1", phone: "9000000000" });
  });
});
