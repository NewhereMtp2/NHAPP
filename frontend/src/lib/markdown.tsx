import type { ReactNode } from "react";

/**
 * A deliberately small Markdown renderer for long-form editorial pages (ADR-089).
 *
 * Why not a library: the only content this renders is Markdown *we* ship in the repo, so the two
 * things a real parser buys — exhaustive CommonMark coverage and hostile-input hardening — buy
 * nothing here, while costing a dependency on every partner-surface bundle. What it does buy is
 * the thing that matters: output is React elements, never `dangerouslySetInnerHTML`, so a stray
 * `<script>` in a content file is printed as text rather than run.
 *
 * The supported subset, which is also the contract the content files are written against:
 *
 *   # ## ###   headings
 *   plain      paragraphs (blank-line separated)
 *   - / *      unordered lists          1. 2.  ordered lists
 *   > quote    blockquote
 *   ---        horizontal rule
 *   **bold**   *italic*   `code`   [label](https://url)
 *
 * Anything else is rendered as literal text. That is a feature: a content author gets a visible
 * oddity instead of silently swallowed content.
 */

const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

/** Split one line into React nodes, honouring bold / italic / code / links. */
function renderInline(line: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let index = 0;
  for (const part of line.split(INLINE)) {
    if (!part) continue;
    const key = `${keyPrefix}-${index++}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      out.push(<strong key={key}>{part.slice(2, -2)}</strong>);
    } else if (part.startsWith("*") && part.endsWith("*")) {
      out.push(<em key={key}>{part.slice(1, -1)}</em>);
    } else if (part.startsWith("`") && part.endsWith("`")) {
      out.push(
        <code
          key={key}
          className="rounded bg-secondary px-1 py-0.5 font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>,
      );
    } else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
      // Only http(s) and mailto: a content file must not be able to smuggle `javascript:` in.
      if (link && /^(https?:|mailto:)/.test(link[2])) {
        out.push(
          <a
            key={key}
            href={link[2]}
            className="underline underline-offset-2 hover:text-brand-ink"
            target={link[2].startsWith("mailto:") ? undefined : "_blank"}
            rel="noreferrer noopener"
          >
            {link[1]}
          </a>,
        );
      } else {
        out.push(<span key={key}>{part}</span>);
      }
    }
  }
  return out;
}

const HEADING_CLASS = [
  "font-serif text-3xl leading-tight",
  "font-serif text-2xl leading-tight",
  "font-serif text-xl leading-tight",
];

/** Group consecutive lines into blocks, then render each block. */
function renderBlocks(source: string): ReactNode[] {
  // HTML comments are how the content files carry authoring instructions to whoever edits them;
  // they are notes to a human, not page content.
  const lines = source
    .replace(/\r\n/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n");
  const out: ReactNode[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];

  function flush() {
    if (paragraph.length > 0) {
      const key = `p-${out.length}`;
      out.push(
        <p key={key} className="text-sm leading-relaxed text-muted-foreground">
          {renderInline(paragraph.join(" "), key)}
        </p>,
      );
      paragraph = [];
    }
    if (list) {
      const key = `l-${out.length}`;
      const Tag = list.ordered ? "ol" : "ul";
      out.push(
        <Tag
          key={key}
          className={`ml-5 space-y-1 text-sm leading-relaxed text-muted-foreground ${
            list.ordered ? "list-decimal" : "list-disc"
          }`}
        >
          {list.items.map((item, i) => (
            <li key={`${key}-${i}`}>{renderInline(item, `${key}-${i}`)}</li>
          ))}
        </Tag>,
      );
      list = null;
    }
    if (quote.length > 0) {
      const key = `q-${out.length}`;
      out.push(
        <blockquote
          key={key}
          className="border-l-2 border-brand pl-3 text-sm italic leading-relaxed text-muted-foreground"
        >
          {renderInline(quote.join(" "), key)}
        </blockquote>,
      );
      quote = [];
    }
  }

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.trim() === "") {
      flush();
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = heading[1].length;
      const key = `h-${out.length}`;
      const Tag = (["h2", "h3", "h4"] as const)[level - 1];
      out.push(
        <Tag key={key} className={HEADING_CLASS[level - 1]}>
          {renderInline(heading[2], key)}
        </Tag>,
      );
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      flush();
      out.push(<hr key={`hr-${out.length}`} className="border-border" />);
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    const quoted = /^>\s?(.*)$/.exec(line);
    if (quoted) {
      if (list || paragraph.length > 0) flush();
      quote.push(quoted[1]);
      continue;
    }
    if (list || quote.length > 0) flush();
    paragraph.push(line.trim());
  }
  flush();
  return out;
}

/** Render a Markdown string as React elements. `source` is repo content, never user input. */
export function Markdown({
  source,
  className = "space-y-3",
}: {
  source: string;
  className?: string;
}) {
  return <div className={className}>{renderBlocks(source)}</div>;
}
