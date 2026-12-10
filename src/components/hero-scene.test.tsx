// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import HeroScene from "./hero-scene";
import { webglAvailable } from "@/lib/webgl";

// jsdom has no layout observers; the scene uses both.
class NoopObserver { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal("IntersectionObserver", NoopObserver);
vi.stubGlobal("ResizeObserver", NoopObserver);

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("H1: hero without WebGL", () => {
  it("webglAvailable is false when getContext returns null or throws", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(webglAvailable()).toBe(false);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => { throw new Error("blocked"); });
    expect(webglAvailable()).toBe(false);
  });

  it("renders the static fallback and signals ready when WebGL is unavailable", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const ready = vi.fn();
    window.addEventListener("hero-ready", ready);
    const { container } = render(<HeroScene onPlay={() => {}} />);
    expect(container.querySelector(".hero-fallback")).not.toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
    await waitFor(() => expect(ready).toHaveBeenCalled());
    window.removeEventListener("hero-ready", ready);
  });

  it("falls back instead of crashing when the 3D scene throws while mounting", async () => {
    // Pretend WebGL exists for the feature check, so the scene mounts and then fails inside three.js.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as RenderingContext);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(<HeroScene onPlay={() => {}} />);
    await waitFor(() => expect(container.querySelector(".hero-fallback")).not.toBeNull());
  });
});
