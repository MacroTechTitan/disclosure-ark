import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';

export type Doc = { n: number; title: string; summary?: string; status: string; html: string };

const ROOT = path.join(process.cwd(), 'content');

function parse(input: string): { meta: Record<string, string>; body: string } {
  // Normalise CRLF (Windows checkouts with core.autocrlf) so front matter is always found.
  const raw = input.replace(/\r\n?/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(raw);
  if (!m) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  for (const line of (m[1] ?? '').split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: m[2] ?? '' };
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Minimal Markdown: headings, paragraphs, lists, bold, inline code, links. Input is escaped first. */
function inline(s: string): string {
  return escapeHtml(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2">$1</a>');
}

export function renderMarkdown(md: string): string {
  return md
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const h = /^(#{2,3})\s+(.*)$/.exec(block);
      if (h) return `<h${h[1]!.length}>${inline(h[2]!)}</h${h[1]!.length}>`;
      const lines = block.split('\n');
      if (lines.every((l) => /^[-*]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
      if (lines.every((l) => /^\d+\.\s+/.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\d+\.\s+/, ''))}</li>`).join('')}</ol>`;
      return `<p>${inline(block.replace(/\n/g, ' '))}</p>`;
    })
    .join('\n');
}

export async function loadDoc(kind: 'policies' | 'guide', n: number): Promise<Doc | null> {
  const file = path.join(ROOT, kind, `${String(n).padStart(2, '0')}.md`);
  try {
    const { meta, body } = parse(await fs.readFile(file, 'utf8'));
    return { n, title: meta.title ?? `Section ${n}`, summary: meta.summary, status: meta.status ?? 'draft', html: renderMarkdown(body) };
  } catch {
    return null;
  }
}

export const POLICY_COUNT = 12;
export const GUIDE_COUNT = 10;

export async function loadAll(kind: 'policies' | 'guide'): Promise<Doc[]> {
  const count = kind === 'policies' ? POLICY_COUNT : GUIDE_COUNT;
  const docs = await Promise.all(Array.from({ length: count }, (_, i) => loadDoc(kind, i + 1)));
  return docs.filter((d): d is Doc => d !== null);
}
