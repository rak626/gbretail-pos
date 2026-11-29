import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import BrandLogo from "./BrandLogo";

afterEach(cleanup);

describe("BrandLogo", () => {
  it("renders the POS icon with the wordmark and EST. 1992 tagline", () => {
    render(<BrandLogo />);

    expect(screen.getByAltText("")).toHaveAttribute("src", "/brand/pos-icon.webp");
    expect(screen.getByText("GB Retail")).toBeInTheDocument();
    expect(screen.getByText("EST. 1992")).toBeInTheDocument();
  });

  it("keeps the tagline legible in dark mode", () => {
    render(<BrandLogo />);

    expect(screen.getByText("EST. 1992")).toHaveClass("dark:text-primary-dark");
  });

  it("renders only an accessible icon in compact mode", () => {
    const { queryByText } = render(<BrandLogo compact />);

    expect(screen.getByAltText("GB Retail")).toHaveAttribute("src", "/brand/pos-icon.webp");
    expect(queryByText("GB Retail")).not.toBeInTheDocument();
    expect(queryByText("EST. 1992")).not.toBeInTheDocument();
  });
});
