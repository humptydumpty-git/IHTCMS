/**
 * Very small Markdown parser for the governance documents.
 *
 * It only understands the subset of Markdown used by the files in
 * `public/governance`: headings, paragraphs, ordered/unordered lists, tables,
 * block quotes, task-list checkboxes, horizontal rules and inline
 * bold/italic/code/links. It deliberately produces a small block tree that is
 * easy to render into a PDF.
 */

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'em'; text: string }
  | { type: 'strong'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string }
  | { type: 'break' };

export type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; content: Inline[] }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'rule' };

const INLINE_PATTERN = /(<br\s*\/?>|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

export function parseInline(source: string): Inline[] {
  // `<br>` is used in the source metadata blocks; treat it as a line break.
  const nodes: Inline[] = [];
  let cursor = 0;
  for (const match of source.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) nodes.push({ type: 'text', text: source.slice(cursor, index) });
    const token = match[0];
    if (/^<br/i.test(token)) {
      nodes.push({ type: 'break' });
    } else if (token.startsWith('**')) {
      nodes.push({ type: 'strong', text: token.slice(2, -2) });
    } else if (token.startsWith('`')) {
      nodes.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      nodes.push(link ? { type: 'link', text: link[1], href: link[2] } : { type: 'text', text: token });
    } else {
      nodes.push({ type: 'em', text: token.slice(1, -1) });
    }
    cursor = index + token.length;
  }
  if (cursor < source.length) nodes.push({ type: 'text', text: source.slice(cursor) });
  return nodes;
}

export function inlineToText(nodes: Inline[]): string {
  return nodes.map((node) => (node.type === 'break' ? ' ' : node.text)).join('');
}

function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

const isTableDivider = (line: string) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim());

export function parseMarkdown(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let index = 0;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    // The drafts never hard-wrap a sentence across source lines, but they do
    // rely on a line break in the metadata blocks, so each source line becomes
    // its own line in the output.
    blocks.push({ type: 'paragraph', content: parseInline(paragraph.join(' <br> ').trim()) });
    paragraph = [];
  };

  while (index < lines.length) {
    const raw = lines[index];
    const line = raw.trimEnd();

    if (!line.trim()) {
      flushParagraph();
      index += 1;
      continue;
    }

    // Horizontal rule.
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      flushParagraph();
      blocks.push({ type: 'rule' });
      index += 1;
      continue;
    }

    // ATX heading.
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2].trim() });
      index += 1;
      continue;
    }

    // Table.
    if (line.trim().startsWith('|') && index + 1 < lines.length && isTableDivider(lines[index + 1])) {
      flushParagraph();
      const head = splitRow(line);
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        rows.push(splitRow(lines[index]));
        index += 1;
      }
      blocks.push({ type: 'table', head, rows });
      continue;
    }

    // Block quote.
    if (line.trimStart().startsWith('>')) {
      flushParagraph();
      const quoted: string[] = [];
      while (index < lines.length && lines[index].trimStart().startsWith('>')) {
        quoted.push(lines[index].trimStart().replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push({ type: 'quote', blocks: parseMarkdown(quoted.join('\n')) });
      continue;
    }

    // Lists (ordered, unordered, task list).
    const listItem = /^\s*(?:(\d+)[.)]|([-*+]))\s+(.*)$/.exec(line);
    if (listItem) {
      flushParagraph();
      const ordered = Boolean(listItem[1]);
      const items: Inline[][] = [];
      while (index < lines.length) {
        const current = /^\s*(?:(\d+)[.)]|([-*+]))\s+(.*)$/.exec(lines[index]);
        if (current && Boolean(current[1]) === ordered) {
          items.push(parseInline(current[3].trim()));
          index += 1;
          continue;
        }
        // Continuation line for the previous item (indented or a footnote-less wrap).
        if (lines[index].trim() && /^\s{2,}\S/.test(lines[index]) && items.length) {
          const previous = items[items.length - 1];
          const extra = parseInline(lines[index].trim());
          items[items.length - 1] = [...previous, { type: 'text', text: ' ' }, ...extra];
          index += 1;
          continue;
        }
        break;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    paragraph.push(line.replace(/<br\s*\/?>\s*$/, '').trimEnd());
    index += 1;
  }

  flushParagraph();
  return blocks;
}

/** Best-effort document title: the first level-1 heading, else the first heading. */
export function markdownTitle(blocks: Block[], fallback: string): string {
  const h1 = blocks.find((block): block is Extract<Block, { type: 'heading' }> => block.type === 'heading' && block.level === 1);
  if (h1) return h1.text;
  const anyHeading = blocks.find((block): block is Extract<Block, { type: 'heading' }> => block.type === 'heading');
  return anyHeading ? anyHeading.text : fallback;
}
