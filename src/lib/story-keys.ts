export type StoryKeyAction = "next" | "prev" | "exit" | null;

/**
 * Maps a keydown to a story action. Arrow and Page keys always navigate, even when a button has focus
 * (e.g. after clicking "Next"). Typing fields keep their keys. Space and Enter on a focused button or
 * link keep their normal meaning (activate it); elsewhere Space advances.
 */
export function storyKeyAction(key: string, target: EventTarget | null): StoryKeyAction {
  const el = target instanceof Element ? target : null;
  if (el?.closest("input, select, textarea, [contenteditable=''], [contenteditable='true']")) return null;
  if (key === "ArrowRight" || key === "PageDown") return "next";
  if (key === "ArrowLeft" || key === "PageUp") return "prev";
  if (key === "Escape") return "exit";
  if (key === " ") return el?.closest("button, a, [role='button']") ? null : "next";
  return null;
}
