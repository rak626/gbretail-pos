import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ErrorMessage } from "./error-message";

afterEach(cleanup);

describe("ErrorMessage", () => {
  it("announces the safe message as an alert", () => {
    render(<ErrorMessage message="Check your connection and try again." />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("aria-live", "assertive");
    expect(alert).toHaveTextContent("Check your connection and try again.");
  });

  it("shows a category title above the detail", () => {
    render(<ErrorMessage title="Service unavailable" message="The service is temporarily unavailable. Try again later." />);

    expect(screen.getByText("Service unavailable")).toBeInTheDocument();
    expect(screen.getByText("The service is temporarily unavailable. Try again later.")).toBeInTheDocument();
  });

  it("renders nothing when there is no message", () => {
    const { container } = render(<ErrorMessage message={null} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("offers retry only when the failure is retryable", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<ErrorMessage message="Check your connection." retryable onRetry={onRetry} />);

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<ErrorMessage message="Check your connection." onRetry={onRetry} />);
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });
});
