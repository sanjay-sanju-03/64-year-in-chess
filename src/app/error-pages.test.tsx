// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import NotFound from "./not-found";
import ErrorPage from "./error";
import GlobalError from "./global-error";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("M4: themed error pages", () => {
  it("not-found shows the themed status screen with a way home", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "This square is empty." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to the board" }).getAttribute("href")).toBe("/");
    expect(document.querySelector(".status-card")).not.toBeNull();
  });

  it("error boundary page shows a retry button that calls retry()", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const retry = vi.fn();
    render(<ErrorPage error={new Error("boom")} retry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
    expect(document.body.textContent).not.toContain("boom");
  });

  it("global-error renders a full document without leaking the error message", () => {
    const html = renderToString(<GlobalError error={new Error("secret internal detail")} retry={() => {}} />);
    expect(html).toMatch(/^<html/);
    expect(html).toContain("Try again");
    expect(html).not.toContain("secret internal detail");
  });
});
