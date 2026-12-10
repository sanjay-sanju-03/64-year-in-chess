import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

const directives = (csp: string) => Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));

describe("M7 / R2: security headers", () => {
  it("next.config applies the headers to every path and hides X-Powered-By", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await nextConfig.headers!();
    expect(rules[0].source).toBe("/:path*");
    const keys = rules[0].headers.map((h) => h.key);
    for (const k of ["Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Permissions-Policy"]) expect(keys).toContain(k);
  });

  it("production CSP blocks framing, plugins, eval and foreign scripts but allows Chess.com avatars", () => {
    const d = directives(contentSecurityPolicy(false));
    expect(d["frame-ancestors"]).toEqual(["'none'"]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["script-src"]).not.toContain("'unsafe-eval'");
    expect(d["script-src"].every((s: string) => !s.startsWith("http") && s !== "*")).toBe(true);
    expect(d["img-src"]).toContain("https://*.chesscomfiles.com");
    expect(d["connect-src"]).toEqual(["'self'"]);
  });

  it("dev CSP adds only what the dev server needs (eval and HMR websocket)", () => {
    const d = directives(contentSecurityPolicy(true));
    expect(d["script-src"]).toContain("'unsafe-eval'");
    expect(d["connect-src"]).toContain("ws:");
  });

  it("sets nosniff, DENY and a strict referrer policy", () => {
    const h = Object.fromEntries(securityHeaders(false).map((x) => [x.key, x.value]));
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
  });
});
