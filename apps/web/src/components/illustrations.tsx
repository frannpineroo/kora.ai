"use client";

import { useT } from "@/i18n/client";

/** Ilustraciones planas para estados vacíos. Usan los tokens, así se adaptan a claro y oscuro. */

export function NotesIllustration({ label }: { label?: string }) {
  const t = useT();
  return (
    <svg width="240" height="160" viewBox="0 0 240 160" role="img" aria-label={label ?? t.illustrations.notes}>
      <ellipse cx="120" cy="146" rx="92" ry="8" style={{ fill: "var(--sidebar)" }} />
      <rect x="44" y="40" width="110" height="96" rx="12" style={{ fill: "var(--hover)" }} />
      <path d="M44 52a12 12 0 0 1 12-12h28l10 10h48a12 12 0 0 1 12 12H44z" style={{ fill: "var(--line-strong)" }} />
      <g transform="rotate(8 124 69)">
        <rect x="86" y="20" width="76" height="98" rx="8" style={{ fill: "var(--fg)" }} />
        <rect x="96" y="34" width="44" height="6" rx="3" style={{ fill: "var(--s-cover, var(--quote))" }} />
        <rect x="96" y="48" width="56" height="4" rx="2" opacity="0.5" style={{ fill: "var(--muted)" }} />
        <rect x="96" y="58" width="50" height="4" rx="2" opacity="0.5" style={{ fill: "var(--muted)" }} />
        <rect x="96" y="68" width="54" height="4" rx="2" opacity="0.5" style={{ fill: "var(--muted)" }} />
        <rect x="96" y="82" width="34" height="10" rx="5" style={{ fill: "var(--s, var(--accent))" }} />
      </g>
      <rect x="36" y="74" width="134" height="64" rx="14" style={{ fill: "var(--s-cover, var(--quote))" }} />
      <circle cx="103" cy="106" r="14" fill="none" strokeWidth="2" style={{ stroke: "var(--s, var(--accent))" }} />
      <path d="M97 106h12M103 100v12" strokeWidth="2" strokeLinecap="round" style={{ stroke: "var(--s, var(--accent))" }} />
      <circle cx="190" cy="44" r="6" style={{ fill: "var(--accent)" }} />
      <circle cx="206" cy="70" r="3" style={{ fill: "var(--s, var(--accent))" }} />
      <circle cx="30" cy="52" r="4" style={{ fill: "var(--line-strong)" }} />
    </svg>
  );
}

export function ShelfIllustration() {
  const t = useT();
  return (
    <svg width="260" height="160" viewBox="0 0 260 160" role="img" aria-label={t.illustrations.shelf}>
      <ellipse cx="130" cy="146" rx="110" ry="8" style={{ fill: "var(--sidebar)" }} />
      <rect x="40" y="128" width="180" height="10" rx="5" style={{ fill: "var(--line-strong)" }} />
      <rect x="58" y="50" width="26" height="78" rx="6" data-subject="celeste" style={{ fill: "var(--s)" }} />
      <rect x="88" y="34" width="30" height="94" rx="6" data-subject="arena" style={{ fill: "var(--s)" }} />
      <rect x="122" y="60" width="22" height="68" rx="6" data-subject="turquesa" style={{ fill: "var(--s)" }} />
      <rect x="152" y="44" width="28" height="84" rx="6" data-subject="salvia" transform="rotate(10 166 86)" style={{ fill: "var(--s)" }} />
      <rect x="96" y="48" width="14" height="4" rx="2" opacity="0.5" style={{ fill: "var(--bg)" }} />
      <rect x="64" y="64" width="14" height="4" rx="2" opacity="0.5" style={{ fill: "var(--bg)" }} />
      <circle cx="212" cy="40" r="6" style={{ fill: "var(--accent)" }} />
      <circle cx="40" cy="70" r="4" style={{ fill: "var(--line-strong)" }} />
      <circle cx="226" cy="66" r="3" opacity="0.6" style={{ fill: "var(--accent)" }} />
    </svg>
  );
}

export function UploadIllustration() {
  const t = useT();
  return (
    <svg width="220" height="150" viewBox="0 0 220 150" role="img" aria-label={t.illustrations.upload}>
      <ellipse cx="110" cy="138" rx="80" ry="7" style={{ fill: "var(--sidebar)" }} />
      <rect x="66" y="30" width="88" height="104" rx="12" style={{ fill: "var(--hover)" }} />
      <rect x="80" y="48" width="48" height="6" rx="3" style={{ fill: "var(--line-strong)" }} />
      <rect x="80" y="62" width="60" height="4" rx="2" style={{ fill: "var(--line-strong)" }} />
      <rect x="80" y="72" width="54" height="4" rx="2" style={{ fill: "var(--line-strong)" }} />
      <circle cx="110" cy="104" r="18" style={{ fill: "var(--s, var(--accent))" }} />
      <path d="M110 112V96M103 103l7-7 7 7" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--bg)" }} />
      <circle cx="172" cy="36" r="5" style={{ fill: "var(--accent)" }} />
      <circle cx="44" cy="58" r="4" style={{ fill: "var(--line-strong)" }} />
    </svg>
  );
}
