import { describe, expect, it, vi } from "vitest";

let osDark = true;
let onOsChange = () => {};
vi.stubGlobal("matchMedia", () => ({
  get matches() {
    return osDark;
  },
  addEventListener: (_: string, l: () => void) => {
    onOsChange = l;
  },
}));
const { resolvedTheme, setThemeMode } = await import("./theme");

describe("theme", () => {
  it("follows the OS in system mode only", () => {
    const html = document.documentElement;
    expect(html.dataset.theme).toBe("dark");

    osDark = false;
    onOsChange();
    expect(html.dataset.theme).toBe("light");

    setThemeMode("dark");
    onOsChange();
    expect(resolvedTheme()).toBe("dark");
    expect(html.dataset.theme).toBe("dark");

    setThemeMode("system");
    expect(html.dataset.theme).toBe("light");
  });
});
