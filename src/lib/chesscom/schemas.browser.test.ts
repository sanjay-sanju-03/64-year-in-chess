// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { usernameSchema } from "./schemas";

describe("R2: Zod stays within the CSP in the browser", () => {
  it("enables jitless mode so Zod never probes new Function()", () => {
    expect(z.config().jitless).toBe(true);
    expect(usernameSchema.safeParse("hikaru").success).toBe(true);
  });
});
