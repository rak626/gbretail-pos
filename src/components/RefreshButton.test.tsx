import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import RefreshButton from "./RefreshButton";

afterEach(cleanup);

describe("RefreshButton", () => {
  it("renders the default label and fires onClick", () => {
    const onClick = vi.fn();
    render(<RefreshButton onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("disables and spins while loading", () => {
    render(<RefreshButton onClick={() => {}} loading />);
    const button = screen.getByRole("button", { name: "Refresh" });
    expect(button).toBeDisabled();
    expect(button.querySelector("svg")).toHaveClass("animate-spin");
  });

  it("uses the label as the accessible name when icon-only", () => {
    render(<RefreshButton onClick={() => {}} size="icon" label="Reload" />);
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
  });
});
