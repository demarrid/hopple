import Link from "next/link";
import { RARITY_LABEL, POINTS, type Rarity } from "@/lib/types";

export const RARITY_STYLE: Record<Rarity, { bg: string; text: string; ring: string }> = {
  1: { bg: "bg-stone-200", text: "text-stone-700", ring: "ring-stone-300" },
  2: { bg: "bg-emerald-100", text: "text-emerald-800", ring: "ring-emerald-300" },
  3: { bg: "bg-sky-100", text: "text-sky-800", ring: "ring-sky-300" },
  4: { bg: "bg-violet-100", text: "text-violet-800", ring: "ring-violet-300" },
  5: { bg: "bg-amber-100", text: "text-amber-900", ring: "ring-amber-400" },
};

export function RarityPill({ r, showPoints = false }: { r: Rarity; showPoints?: boolean }) {
  const s = RARITY_STYLE[r];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${s.bg} ${s.text}`}>
      {"●".repeat(r)}
      <span className="ml-0.5">{RARITY_LABEL[r]}</span>
      {showPoints && <span className="opacity-70">· {POINTS[r]}</span>}
    </span>
  );
}

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2 font-bold tracking-tight">
      <svg width={small ? 22 : 30} height={small ? 22 : 30} viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="14" fill="var(--color-pad)" />
        <path d="M16 16 L30 9 A14 14 0 0 1 30 23 Z" fill="var(--color-paper)" />
        <circle cx="11" cy="12" r="2.2" fill="var(--color-paper)" />
      </svg>
      <span className={small ? "text-lg" : "text-3xl"}>hopple</span>
    </Link>
  );
}

export function Avatar({ name, color, size = 32 }: { name: string; color: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ background: color, width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Button({
  children, onClick, variant = "primary", disabled, type = "button", className = "", style,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "outline";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
  style?: React.CSSProperties;
}) {
  const base = "rounded-xl px-4 py-2.5 font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none";
  const v = {
    primary: "bg-ink text-paper hover:bg-stone-800",
    outline: "border border-stone-300 bg-white hover:bg-stone-50",
    ghost: "hover:bg-stone-200/60",
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${v} ${className}`} style={style}>
      {children}
    </button>
  );
}
