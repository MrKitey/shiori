import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import "../i18n";
import { Pagination, pageNumbers, Stars } from "./ui";

vi.mock("@tauri-apps/api/core", () => ({ convertFileSrc: (p: string) => p }));

describe("Pagination", () => {
  it("is hidden with a single page", () => {
    const { container } = render(<Pagination page={1} pageCount={1} onPage={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("marks the current page and navigates", async () => {
    const onPage = vi.fn();
    render(<Pagination page={1} pageCount={2} onPage={onPage} />);
    expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Page précédente" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Page suivante" }));
    expect(onPage).toHaveBeenCalledWith(2);
  });
});

describe("pageNumbers", () => {
  it("collapses distant pages into gaps", () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(10, 50)).toEqual([1, null, 8, 9, 10, 11, 12, null, 50]);
  });
});

describe("Stars", () => {
  it("lets the user pick a rating", async () => {
    const onChange = vi.fn();
    render(<Stars value={3} onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "3 sur 5" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "5 sur 5" }));
    expect(onChange).toHaveBeenCalledWith(5);
  });
});
