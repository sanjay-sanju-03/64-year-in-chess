// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { storyKeyAction } from "./story-keys";
const el = (html: string) => {
  document.body.innerHTML = html;
  return document.body.querySelector("[data-t]") as HTMLElement;
};
describe("M8: story keyboard navigation", () => {
  it("arrow and Page keys navigate even when a button has focus", () => {
    const btn = el(`<button data-t>Next</button>`);
    expect(storyKeyAction("ArrowRight", btn)).toBe("next");
    expect(storyKeyAction("PageDown", btn)).toBe("next");
    expect(storyKeyAction("ArrowLeft", btn)).toBe("prev");
    expect(storyKeyAction("PageUp", btn)).toBe("prev");
    expect(storyKeyAction("ArrowRight", el(`<a href="#" data-t>x</a>`))).toBe("next");
  });
  it("Space activates a focused button or link instead of also advancing", () => {
    expect(storyKeyAction(" ", el(`<button data-t>Open</button>`))).toBeNull();
    expect(storyKeyAction(" ", el(`<a href="#"><span data-t>x</span></a>`))).toBeNull();
    expect(storyKeyAction(" ", el(`<div data-t>chapter</div>`))).toBe("next");
    expect(storyKeyAction(" ", document.body)).toBe("next");
  });
  it("typing fields keep every key", () => {
    for (const html of [`<input data-t>`, `<textarea data-t></textarea>`, `<select data-t></select>`, `<div contenteditable="true"><p data-t>x</p></div>`])
      for (const k of ["ArrowRight", "ArrowLeft", " ", "Escape"]) expect(storyKeyAction(k, el(html)), `${html} ${k}`).toBeNull();
  });
  it("Escape exits; other keys do nothing", () => {
    expect(storyKeyAction("Escape", document.body)).toBe("exit");
    expect(storyKeyAction("a", document.body)).toBeNull();
    expect(storyKeyAction("Enter", el(`<div data-t></div>`))).toBeNull();
    expect(storyKeyAction("ArrowRight", null)).toBe("next");
  });
});
