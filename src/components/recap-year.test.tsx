// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
vi.mock("./recap", () => ({ Recap: ({ username, year }: { username: string; year: number }) => `RECAP ${username} ${year} ${typeof year}` }));
import { RecapYear } from "./recap-year";
afterEach(cleanup);
describe("L6: invalid years in the recap URL", () => {
  it.each(["abc", "NaN", "20245", "2024.5", "0x7e8", " 2024", "1999"])("shows a friendly screen for %j", (year) => {
    render(<RecapYear username="hikaru" year={year} />);
    expect(screen.getByRole("heading", { name: "That year isn't available." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Pick a year" }).getAttribute("href")).toBe("/recap/hikaru");
    expect(document.body.textContent).not.toContain("NaN");
    expect(document.body.textContent).not.toContain("RECAP");
  });
  it("passes a valid year through as a number", () => {
    render(<RecapYear username="hikaru" year="2024" />);
    expect(document.body.textContent).toBe("RECAP hikaru 2024 number");
  });
});
