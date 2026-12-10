"use client";
import { useState, type ReactNode } from "react";

/** Remote avatar that swaps to `fallback` (or nothing) if the image fails to load. */
export function Avatar({ src, alt, size, className, fallback = null }: { src?: string; alt: string; size: number; className?: string; fallback?: ReactNode }) {
  const [failed, setFailed] = useState<string | undefined>();
  if (!src || failed === src) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element -- remote Chess.com avatar, not optimised
  return <img src={src} alt={alt} width={size} height={size} className={className} onError={() => setFailed(src)} />;
}
