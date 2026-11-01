import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import "@/i18n";
import { DateTimePicker } from "./DateTimePicker";

describe("DateTimePicker", () => {
  it("keeps the time when picking a day, and the day when picking a time", async () => {
    const onChange = vi.fn();
    render(<DateTimePicker value="2025-01-06T20:30" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /2025/ }));
    await userEvent.click(screen.getByRole("button", { name: "15" }));
    expect(onChange).toHaveBeenLastCalledWith("2025-01-15T20:30");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Heure" }), "8");
    expect(onChange).toHaveBeenLastCalledWith("2025-01-06T08:30");
  });
});
