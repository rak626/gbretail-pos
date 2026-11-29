import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import ErrorPage from "./error";

afterEach(cleanup);

describe("ErrorPage", () => {
  it("hides the raw exception and shows a safe retry message", () => {
    const reset = vi.fn();

    render(
      <ErrorPage
        error={new Error("P2014: foreign key constraint failed on `orders.shopId`")}
        reset={reset}
      />
    );

    expect(screen.queryByText(/P2014|foreign key/)).not.toBeInTheDocument();
    expect(screen.getByText("Something went wrong. Try again.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });
});
