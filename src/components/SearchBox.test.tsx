import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import SearchBox from "./SearchBox";

afterEach(cleanup);

function Controlled({ onClear }: { onClear?: () => void }) {
  const [value, setValue] = useState("");
  return (
    <SearchBox
      placeholder="Search products"
      value={value}
      onValueChange={setValue}
      onSearch={() => {}}
      onClear={onClear}
      variant="plain"
    />
  );
}

describe("SearchBox", () => {
  it("keeps a short query instead of clearing the controlled input", () => {
    const onClear = vi.fn();
    render(<Controlled onClear={onClear} />);
    const input = screen.getByPlaceholderText("Search products");

    fireEvent.change(input, { target: { value: "a" } });

    expect(input).toHaveValue("a");
    expect(onClear).not.toHaveBeenCalled();
  });
});
