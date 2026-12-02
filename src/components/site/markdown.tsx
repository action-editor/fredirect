import type { ReactNode } from "react";

/**
 * A small, safe Markdown subset for the legal pages an admin can edit:
 * headings (#, ##, ###), paragraphs, "- " lists, **bold**, *italic* and
 * [text](address) links to https, http, mailto or a path on this site.
 * Everything is drawn as React elements; no HTML from the text is used.
 */

const H = [
  "",
  "text-6 font-extrabold text-gray-12",
  "text-5 font-bold text-gray-12",
  "text-4 font-bold text-gray-12",
];

function safeHref(href: string): string | null {
  const value = href.trim();
  if (/^(https?:|mailto:)/i.test(value)) return value;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  return null;
}

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const key = `${keyBase}-${i++}`;
    if (match[1] !== undefined) {
      const href = safeHref(match[2]);
      const external = href ? /^https?:/i.test(href) : false;
      out.push(
        href ? (
          <a
            key={key}
            className="text-sky-11"
            href={href}
            {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
          >
            {match[1]}
          </a>
        ) : (
          match[1]
        ),
      );
    } else if (match[3] !== undefined) {
      out.push(
        <strong key={key} className="text-gray-12">
          {match[3]}
        </strong>,
      );
    } else {
      out.push(<em key={key}>{match[4]}</em>);
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  let paragraph: string[] = [];
  let list: string[] = [];

  const flush = () => {
    const key = `b${blocks.length}`;
    if (paragraph.length) {
      blocks.push(<p key={key}>{inline(paragraph.join(" "), key)}</p>);
      paragraph = [];
    }
    if (list.length) {
      const items = list;
      blocks.push(
        <ul key={`${key}l`} className="list-disc pl-5 space-y-2">
          {items.map((item, i) => (
            <li key={i}>{inline(item, `${key}l${i}`)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (!line.trim()) {
      flush();
    } else if (heading) {
      flush();
      const level = heading[1].length;
      const Tag = (["h2", "h2", "h3", "h4"] as const)[level];
      blocks.push(
        <Tag key={`b${blocks.length}`} className={H[level]}>
          {inline(heading[2], `h${blocks.length}`)}
        </Tag>,
      );
    } else if (bullet) {
      if (paragraph.length) {
        const items = list;
        list = [];
        flush();
        list = items;
      }
      list.push(bullet[1]);
    } else {
      if (list.length) flush();
      paragraph.push(line.trim());
    }
  }
  flush();
  return <>{blocks}</>;
}
