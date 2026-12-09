import type { ReactNode } from "react";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand" aria-label="64, Your Year in Chess">
      <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
      {!compact && <span className="brand-text"><b>64</b><small>Your year in chess</small></span>}
    </span>
  );
}

export function ArrowIcon({ direction = "right" }: { direction?: "right" | "left" | "down" }) {
  const rot = direction === "left" ? 180 : direction === "down" ? 90 : 0;
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="icon" style={rot ? { transform: `rotate(${rot}deg)` } : undefined}><path d="M4 12h15m-6-6 6 6-6 6" /></svg>;
}

export function Chip({ children, dot = false, className = "" }: { children: ReactNode; dot?: boolean; className?: string }) {
  return <span className={`chip ${dot ? "chip-dot" : ""} ${className}`}>{children}</span>;
}

export function StatusScreen({ icon, tone = "alert", kicker, title, body, children }: { icon: string; tone?: "alert" | "calm"; kicker: string; title: string; body: ReactNode; children?: ReactNode }) {
  return (
    <main className="status-page" role={tone === "alert" ? "alert" : undefined}>
      <div className="status-card box">
        <div className={`status-icon ${tone === "calm" ? "calm" : ""}`} aria-hidden="true">{icon}</div>
        <p className="eyebrow" style={{ marginTop: 26 }}>{kicker}</p>
        <h1 className="display">{title}</h1>
        <p>{body}</p>
        {children && <div className="status-actions">{children}</div>}
      </div>
    </main>
  );
}
