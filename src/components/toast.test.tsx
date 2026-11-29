import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { showToast, ToastViewport } from "./toast";
import { toastAlert } from "@/lib/userFacingError";
import { ApiError } from "@/lib/apiClient";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ToastViewport", () => {
  it("shows a dismissible notification without a modal dialog", () => {
    render(<ToastViewport />);

    act(() => {
      showToast({ title: "Export failed", description: "Something went wrong on our side. Try again.", category: "server" });
    });

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Export failed");
    fireEvent.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("auto-dismisses after its duration", () => {
    vi.useFakeTimers();
    render(<ToastViewport />);

    act(() => {
      showToast({ title: "Queued bills synced", durationMs: 1000 });
    });
    expect(screen.getByRole("status")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders the mapped message when a caller reports an API error", () => {
    render(<ToastViewport />);

    act(() => {
      showToast(toastAlert(new ApiError("P2014: foreign key constraint failed", 500, "DB_WRITE_FAILED"), "Sync failed"));
    });

    expect(screen.queryByText(/P2014|foreign key/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Something went wrong on our side. Try again.");
  });
});
