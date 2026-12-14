"use client";

import { Fragment, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import type { Dictionary } from "@/i18n/dictionaries";
import type { CitationSource } from "@/lib/tutor-types";

/**
 * Texto de una respuesta de kora: Markdown simple (párrafos, listas, títulos, negrita)
 * con las citas [n] convertidas en chips "pág. 9" que abren la fuente.
 * El primer párrafo, si es corto, va destacado en Fraunces (respuesta directa).
 */
export function AnswerText({
  text,
  sources,
  onCite,
  streaming,
  lead = true,
}: {
  text: string;
  sources: CitationSource[];
  onCite?: (source: CitationSource) => void;
  streaming?: boolean;
  lead?: boolean;
}) {
  const chip = useT().consultas.chip;
  const labels = citationLabels(sources, chip);
  const blocks = parseBlocks(text);
  const caret = streaming ? <span aria-hidden="true" className="ml-0.5 inline-block h-[1.05em] w-[7px] translate-y-[3px] animate-pulse rounded-[2px] bg-accent" /> : null;

  const inline = (s: string) => renderInline(s, sources, labels, chip, onCite);

  return (
    <div className="flex flex-col gap-3.5 text-[15px] leading-[1.7] text-fg-soft">
      {blocks.map((b, i) => {
        const last = i === blocks.length - 1;
        const tail = last ? caret : null;
        if (b.type === "heading") {
          return (
            <h3 key={i} className="mt-2 font-display text-[19px] font-normal leading-snug text-fg">
              {inline(b.text)}
              {tail}
            </h3>
          );
        }
        if (b.type === "list") {
          const List = b.ordered ? "ol" : "ul";
          return (
            <List key={i} className="flex flex-col gap-2 pl-1">
              {b.items.map((item, j) => (
                <li key={j} className="flex gap-3">
                  {b.ordered ? (
                    <span className="w-5 shrink-0 text-right font-display italic text-accent-text">{j + 1}</span>
                  ) : (
                    <span aria-hidden="true" className="mt-[0.7em] size-[5px] shrink-0 rounded-full bg-s" />
                  )}
                  <span className="min-w-0">
                    {inline(item)}
                    {last && j === b.items.length - 1 ? tail : null}
                  </span>
                </li>
              ))}
            </List>
          );
        }
        const isLead = lead && i === 0 && blocks.length > 1 && b.text.length < 240;
        return (
          <p key={i} className={isLead ? "font-display text-[20px] leading-[1.45] text-fg" : ""}>
            {inline(b.text)}
            {tail}
          </p>
        );
      })}
      {!blocks.length && caret && <p>{caret}</p>}
    </div>
  );
}

type Block =
  | { type: "p"; text: string }
  | { type: "heading"; text: string }
  | { type: "list"; ordered: boolean; items: string[] };

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: "p", text: para.join("\n") });
    para = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = line.match(/^\s{0,3}#{1,4}\s+(.*)$/);
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (heading) {
      flush();
      blocks.push({ type: "heading", text: heading[1] });
    } else if (bullet || ordered) {
      flush();
      const isOrdered = Boolean(ordered);
      const item = (bullet ?? ordered)![1];
      const prev = blocks[blocks.length - 1];
      if (prev?.type === "list" && prev.ordered === isOrdered) prev.items.push(item);
      else blocks.push({ type: "list", ordered: isOrdered, items: [item] });
    } else {
      const prev = blocks[blocks.length - 1];
      // Línea que sigue a un ítem de lista sin línea en blanco: es parte del ítem.
      if (!para.length && prev?.type === "list" && /^\s+/.test(raw)) prev.items[prev.items.length - 1] += ` ${line.trim()}`;
      else para.push(line);
    }
  }
  flush();
  return blocks;
}

/** "pág. 9" si es del PDF más citado; "Práctica 3 · pág. 4" si es de otro. */
type ChipText = Dictionary["consultas"]["chip"];

export function citationLabels(sources: CitationSource[], chip: ChipText): Map<number, string> {
  const counts = new Map<string, number>();
  for (const s of sources) counts.set(s.materialId, (counts.get(s.materialId) ?? 0) + 1);
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const labels = new Map<number, string>();
  for (const s of sources) {
    const page = s.page ? chip.page(s.page) : chip.source;
    labels.set(s.n, s.materialId === main ? page : `${shortTitle(s.materialTitle)} · ${page}`);
  }
  return labels;
}

export function shortTitle(title: string): string {
  const t = title.replace(/\.pdf$/i, "").trim();
  return t.length > 22 ? `${t.slice(0, 20).trimEnd()}…` : t;
}

const INLINE = /(\*\*[^*\n]+\*\*|(?:\[\d+\])+|`[^`\n]+`|(?<![*\w])\*(?!\s)[^*\n]+?\*(?!\w)|(?<!\w)_(?!\s)[^_\n]+?_(?!\w))/g;

function renderInline(
  text: string,
  sources: CitationSource[],
  labels: Map<number, string>,
  chip: ChipText,
  onCite?: (s: CitationSource) => void,
): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) out.push(withBreaks(text.slice(last, m.index), k++));
    const tok = m[0];
    if (tok.startsWith("**")) {
      out.push(
        <strong key={k++} className="font-semibold text-fg">
          {tok.slice(2, -2)}
        </strong>,
      );
    } else if (tok.startsWith("[")) {
      const nums = [...tok.matchAll(/\d+/g)].map((x) => Number(x[0]));
      for (const n of nums) {
        const s = sources.find((x) => x.n === n);
        if (!s) continue;
        out.push(
          <button
            key={k++}
            type="button"
            onClick={() => onCite?.(s)}
            title={chip.title(s.materialTitle, s.page)}
            className="mx-0.5 inline-flex h-[22px] translate-y-[-1px] items-center whitespace-nowrap rounded-full bg-accent-soft px-2.5 align-middle text-xs font-semibold leading-none text-accent-text transition-colors hover:bg-accent hover:text-accent-fg"
          >
            {labels.get(n)}
          </button>,
        );
      }
    } else if (tok.startsWith("`")) {
      out.push(
        <code key={k++} className="rounded-md bg-subtle px-1.5 py-0.5 text-[0.92em] text-fg">
          {tok.slice(1, -1)}
        </code>,
      );
    } else {
      out.push(
        <em key={k++} className="italic">
          {tok.slice(1, -1)}
        </em>,
      );
    }
    last = m.index! + tok.length;
  }
  if (last < text.length) out.push(withBreaks(text.slice(last), k++));
  return out;
}

function withBreaks(s: string, key: number): ReactNode {
  const parts = s.split("\n");
  return (
    <Fragment key={key}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {p}
        </Fragment>
      ))}
    </Fragment>
  );
}
