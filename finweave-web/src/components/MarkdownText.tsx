import { Fragment, type ReactNode } from 'react';

function sanitizeHref(raw: string): string | null {
  try {
    const trimmed = raw.trim();
    if (!/^https?:\/\//i.test(trimmed)) return null;
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function renderInlineMarkdown(text: string, keyPrefix = 'il'): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*\n]+?\*\*|`[^`\n]+?`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|\*[^*\s][^*\n]*?\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      nodes.push(<code key={key} className="md-code">{token.slice(1, -1)}</code>);
    } else if (token.startsWith('[')) {
      const linkM = token.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
      const safe = linkM ? sanitizeHref(linkM[2]) : null;
      if (linkM && safe) {
        nodes.push(
          <a key={key} href={safe} target="_blank" rel="noopener noreferrer" className="md-link">
            {linkM[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      nodes.push(token);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function isTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{3,}:?(?:\s*\|\s*:?-{3,}:?)*\s*\|?$/.test(line.trim());
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export function MarkdownText({ text }: { text: string }) {
  const normalized = String(text ?? '').replace(/\r\n/g, '\n');
  if (!normalized) return null;

  const lines = normalized.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    const headingM = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingM) {
      const level = headingM[1].length;
      const content = renderInlineMarkdown(headingM[2].trim(), `h-${i}`);
      if (level <= 2) blocks.push(<h3 key={`b-${i}`} className="md-heading">{content}</h3>);
      else blocks.push(<h4 key={`b-${i}`} className="md-subheading">{content}</h4>);
      i++;
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableCells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitTableCells(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi}>{renderInlineMarkdown(h, `th-${i}-${hi}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {headers.map((_, ci) => (
                    <td key={ci}>{renderInlineMarkdown(r[ci] ?? '', `td-${i}-${ri}-${ci}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (/^\s*(?:[-*•])\s+/.test(line)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && /^\s*(?:[-*•])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*(?:[-*•])\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${start}`} className="md-list">
          {items.map((it, idx) => (
            <li key={idx}>{renderInlineMarkdown(it, `li-${start}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${start}`} className="md-list">
          {items.map((it, idx) => (
            <li key={idx}>{renderInlineMarkdown(it, `oli-${start}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [];
    const start = i;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*(?:[-*•])\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={`p-${start}`} className="md-para">
        {paraLines.map((pl, pi) => (
          <Fragment key={pi}>
            {pi > 0 && <br />}
            {renderInlineMarkdown(pl, `p-${start}-${pi}`)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return <div className="md-root">{blocks}</div>;
}
