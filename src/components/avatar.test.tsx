// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Avatar } from "./avatar";
afterEach(cleanup);
describe("L10: broken avatars fall back", () => {
  it("shows the image, then the fallback once it fails to load", () => {
    render(<Avatar src="https://images.chesscomfiles.com/x.png" alt="me" size={40} fallback={<span>M</span>} />);
    const img = screen.getByRole("img", { name: "me" });
    expect(img.getAttribute("width")).toBe("40");
    fireEvent.error(img);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("M")).toBeTruthy();
  });
  it("renders the fallback (or nothing) without a src", () => {
    const { container, rerender } = render(<Avatar alt="me" size={40} />);
    expect(container.innerHTML).toBe("");
    rerender(<Avatar alt="me" size={40} fallback={<span>M</span>} />);
    expect(screen.getByText("M")).toBeTruthy();
  });
  it("tries again when a new src arrives after a failure", () => {
    const { rerender } = render(<Avatar src="https://a.example/1.png" alt="me" size={40} />);
    fireEvent.error(screen.getByRole("img"));
    rerender(<Avatar src="https://a.example/2.png" alt="me" size={40} />);
    expect(screen.getByRole("img").getAttribute("src")).toBe("https://a.example/2.png");
  });
});
