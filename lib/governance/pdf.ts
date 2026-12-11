import fs from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { parseMarkdown, markdownTitle, type Block, type Inline } from './markdown';

const PAGE_MARGIN = 54;
const FOOTER_SPACE = 40;

const COLORS = {
  ink: '#163a52',
  body: '#2f4353',
  muted: '#66788a',
  green: '#1c6d4a',
  greenSoft: '#e9f4ed',
  line: '#dbe3e8',
  amber: '#8a5d12',
  amberSoft: '#fdf5e6',
  amberLine: '#eedcba',
};

const FONT = { body: 'Helvetica', bold: 'Helvetica-Bold', italic: 'Helvetica-Oblique', mono: 'Courier' };
const SIZE = 10;
const LEADING = 15;

type Doc = PDFKit.PDFDocument;

/** Normalise typographic characters that the standard PDF fonts cannot encode. */
function safeText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0/g, ' ');
}

type RichOptions = {
  x: number;
  width: number;
  size?: number;
  color?: string;
  gap?: number;
};

/**
 * Draw a run of inline nodes as one flowing paragraph.
 *
 * `continued` keeps every run on the same text flow, so bold/italic fragments
 * wrap naturally and justifications/pagination stay consistent. Explicit hard
 * breaks are handled by drawing the run again on a fresh line.
 */
function drawRichText(doc: Doc, input: Inline[], options: RichOptions) {
  const size = options.size ?? SIZE;
  const color = options.color ?? COLORS.body;
  const lineGap = LEADING - size;

  // Split the run into lines at hard breaks; each line still shares one flow.
  const lines: Exclude<Inline, { type: 'break' }>[][] = [[]];
  for (const node of input) {
    if (node.type === 'break') lines.push([]);
    else lines[lines.length - 1].push(node);
  }

  lines.forEach((rawLine, lineIndex) => {
    const nodes = mergeTrailingPunctuation(rawLine);
    doc.x = options.x;
    nodes.forEach((node, index) => {
      const isLastNode = index === nodes.length - 1;
      const isLastLine = lineIndex === lines.length - 1;
      let font = FONT.body;
      let nodeColor = color;
      if (node.type === 'strong') {
        font = FONT.bold;
        nodeColor = COLORS.ink;
      } else if (node.type === 'em') {
        font = FONT.italic;
      } else if (node.type === 'code') {
        font = FONT.mono;
        nodeColor = COLORS.green;
      } else if (node.type === 'link') {
        nodeColor = COLORS.green;
      }
      doc.font(font).fontSize(node.type === 'code' ? size - 0.5 : size).fillColor(nodeColor);
      doc.text(safeText(node.text), {
        continued: !(isLastNode && isLastLine),
        lineGap,
        link: node.type === 'link' && /^https?:/i.test(node.href) ? node.href : null,
      });
    });
  });

  if (options.gap) doc.moveDown(options.gap);
}

/**
 * PDFKit continues styled runs on the same line; a tiny trailing run such as a
 * full stop can spill onto its own line when the previous run ends at the
 * right edge. Merging punctuation into the preceding run avoids that.
 */
function mergeTrailingPunctuation(nodes: Exclude<Inline, { type: 'break' }>[]): Exclude<Inline, { type: 'break' }>[] {
  const merged: Exclude<Inline, { type: 'break' }>[] = [];
  for (const node of nodes) {
    const previous = merged[merged.length - 1];
    if (previous && node.type === 'text' && /^\s*[.,;:!?)\]'"]+\s*$/.test(node.text)) {
      merged[merged.length - 1] = { ...previous, text: previous.text + node.text };
      continue;
    }
    merged.push(node);
  }
  return merged;
}

function plainText(nodes: Inline[]): string {
  return nodes.map((node) => (node.type === 'break' ? ' ' : node.text)).join('');
}

function ensureSpace(doc: Doc, needed: number) {
  const bottom = doc.page.height - PAGE_MARGIN - FOOTER_SPACE;
  if (doc.y + needed > bottom) doc.addPage();
}

function headingStyle(level: number) {
  if (level <= 1) return { size: 19, color: COLORS.ink, before: 0, after: 9 };
  if (level === 2) return { size: 13, color: COLORS.green, before: 18, after: 6 };
  return { size: 10.8, color: COLORS.ink, before: 12, after: 5 };
}

/** Height a list item or paragraph needs, used to avoid orphaned bullets. */
function measuredHeight(doc: Doc, nodes: Inline[], width: number, size = SIZE): number {
  doc.font(FONT.body).fontSize(size);
  return doc.heightOfString(safeText(plainText(nodes)), { width, lineGap: LEADING - size });
}

function drawHeading(doc: Doc, text: string, level: number) {
  const style = headingStyle(level);
  // Keep a heading with at least a couple of lines of the content that follows it.
  ensureSpace(doc, style.before + style.size + style.after + (level <= 1 ? 84 : 56));
  if (style.before) doc.moveDown(style.before / LEADING);
  doc.font(FONT.bold).fontSize(style.size).fillColor(style.color);
  doc.text(safeText(text), PAGE_MARGIN, doc.y, { width: doc.page.width - PAGE_MARGIN * 2 });
  if (level <= 1) {
    doc.moveDown(0.3);
    doc.save().strokeColor(COLORS.green).lineWidth(1.6);
    doc.moveTo(PAGE_MARGIN, doc.y).lineTo(PAGE_MARGIN + 62, doc.y).stroke();
    doc.restore();
  } else if (level === 2) {
    doc.moveDown(0.1);
    doc.save().strokeColor(COLORS.line).lineWidth(0.7);
    doc.moveTo(PAGE_MARGIN, doc.y + 1).lineTo(doc.page.width - PAGE_MARGIN, doc.y + 1).stroke();
    doc.restore();
  }
  doc.moveDown(style.after / LEADING);
}

function drawCallout(doc: Doc, blocks: Block[]) {
  const left = PAGE_MARGIN + 16;
  const innerWidth = doc.page.width - PAGE_MARGIN * 2 - 30;

  // Measure the whole callout so its tinted panel is never split across pages.
  let height = 0;
  for (const block of blocks) {
    if (block.type === 'paragraph') height += measuredHeight(doc, block.content, innerWidth, SIZE - 0.3) + 5;
    else if (block.type === 'list') {
      for (const item of block.items) height += measuredHeight(doc, item, innerWidth - 14, SIZE - 0.3) + 3;
    } else if (block.type === 'heading') height += 18;
  }
  const panelHeight = Math.max(height, 20) + 20;
  ensureSpace(doc, panelHeight + 18);

  const top = doc.y + 3;
  doc.save();
  doc.roundedRect(PAGE_MARGIN, top, doc.page.width - PAGE_MARGIN * 2, panelHeight, 6).fill(COLORS.amberSoft);
  doc.strokeColor(COLORS.amberLine).lineWidth(1).roundedRect(PAGE_MARGIN, top, doc.page.width - PAGE_MARGIN * 2, panelHeight, 6).stroke();
  doc.fillColor(COLORS.amber).rect(PAGE_MARGIN, top, 3.5, panelHeight).fill();
  doc.restore();

  doc.x = left;
  doc.y = top + 9;

  for (const block of blocks) {
    if (block.type === 'paragraph') {
      drawRichText(doc, block.content, { x: left, width: innerWidth, size: SIZE - 0.3, color: COLORS.amber, gap: 2.5 });
    } else if (block.type === 'list') {
      for (const item of block.items) {
        const y = doc.y;
        doc.font(FONT.bold).fontSize(SIZE - 0.3).fillColor(COLORS.amber);
        doc.text('\u2022', left, y, { width: 10, lineBreak: false });
        doc.y = y;
        drawRichText(doc, item, { x: left + 12, width: innerWidth - 12, size: SIZE - 0.3, color: COLORS.amber, gap: 2 });
      }
    } else if (block.type === 'heading') {
      doc.font(FONT.bold).fontSize(SIZE + 0.3).fillColor(COLORS.amber);
      doc.text(safeText(block.text), left, doc.y, { width: innerWidth });
      doc.moveDown(0.15);
    }
  }

  doc.x = PAGE_MARGIN;
  doc.y = top + panelHeight + 14;
}

/** Task-list marker (`- [ ]` / `- [x]`) detected at the start of a list item. */
function takeCheckbox(nodes: Inline[]): { checked: boolean; rest: Inline[] } | null {
  const first = nodes[0];
  if (!first || first.type !== 'text') return null;
  const match = /^\[([ xX])\]\s*/.exec(first.text);
  if (!match) return null;
  const rest = [...nodes];
  const remaining = first.text.slice(match[0].length);
  if (remaining) rest[0] = { type: 'text', text: remaining };
  else rest.shift();
  return { checked: match[1].toLowerCase() === 'x', rest };
}

function drawCheckbox(doc: Doc, checked: boolean, x: number, y: number) {
  const size = 8;
  doc.save().lineWidth(0.9).strokeColor(checked ? COLORS.green : COLORS.muted);
  if (checked) doc.rect(x, y, size, size).fillAndStroke(COLORS.greenSoft, COLORS.green);
  else doc.roundedRect(x, y, size, size, 1.5).stroke();
  if (checked) {
    doc.strokeColor(COLORS.green).lineWidth(1.3);
    doc.moveTo(x + 1.8, y + 4.2).lineTo(x + 3.4, y + 6).lineTo(x + 6.4, y + 2.2).stroke();
  }
  doc.restore();
}

function drawList(doc: Doc, block: Extract<Block, { type: 'list' }>) {
  const gutter = 24;
  const itemWidth = doc.page.width - PAGE_MARGIN * 2 - gutter;

  block.items.forEach((item, index) => {
    ensureSpace(doc, Math.min(measuredHeight(doc, item, itemWidth), 60) + 6);
    const y = doc.y;
    const checkbox = takeCheckbox(item);

    if (checkbox) {
      drawCheckbox(doc, checkbox.checked, PAGE_MARGIN + 4, y + 2.5);
    } else {
      doc.font(FONT.bold).fontSize(SIZE).fillColor(COLORS.green);
      doc.text(block.ordered ? `${index + 1}.` : '\u2022', PAGE_MARGIN + 3, y, { width: 16, align: 'right', lineBreak: false });
    }

    doc.y = y;
    drawRichText(doc, checkbox ? checkbox.rest : item, { x: PAGE_MARGIN + gutter, width: itemWidth });
    doc.x = PAGE_MARGIN;
    doc.moveDown(4 / LEADING);
  });
  doc.moveDown(3 / LEADING);
}

/** Table cells are rendered as plain text: inline markers are stripped. */
function cellText(cell: string | undefined): string {
  return safeText(
    (cell ?? '')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
      .replace(/<br\s*\/?>/gi, ' '),
  );
}

function drawTable(doc: Doc, head: string[], rows: string[][]) {
  const available = doc.page.width - PAGE_MARGIN * 2;
  const header = head.map(cellText);
  const body = rows.map((row) => row.map(cellText));
  const columnCount = Math.max(header.length, ...body.map((row) => row.length));
  const weights = Array.from({ length: columnCount }, (_, index) => {
    const longest = Math.max(header[index]?.length ?? 0, ...body.map((row) => row[index]?.length ?? 0));
    return Math.min(Math.max(longest, 14), 46);
  });
  const weightTotal = weights.reduce((sum, value) => sum + value, 0);
  const widths = weights.map((value) => (value / weightTotal) * available);
  const pad = 6;

  const measureRow = (cells: string[], font: string) => {
    const height = Math.max(
      ...cells.map((cell, index) => {
        doc.font(font).fontSize(SIZE - 0.5);
        return doc.heightOfString(cell || ' ', { width: (widths[index] ?? 60) - pad * 2, lineGap: 2 });
      }),
    );
    return height + pad * 2;
  };

  const drawRow = (cells: string[], bold: boolean, background?: string) => {
    const font = bold ? FONT.bold : FONT.body;
    const rowHeight = measureRow(cells, font);
    const top = doc.y;
    if (background) doc.save().rect(PAGE_MARGIN, top, available, rowHeight).fill(background).restore();
    let x = PAGE_MARGIN;
    cells.forEach((cell, index) => {
      doc.font(font).fontSize(SIZE - 0.5).fillColor(bold ? COLORS.ink : COLORS.body);
      doc.text(cell ?? '', x + pad, top + pad, { width: (widths[index] ?? 60) - pad * 2, lineGap: 2 });
      x += widths[index] ?? 60;
    });
    doc.save().strokeColor(COLORS.line).lineWidth(0.7);
    doc.moveTo(PAGE_MARGIN, top + rowHeight).lineTo(PAGE_MARGIN + available, top + rowHeight).stroke();
    doc.restore();
    doc.x = PAGE_MARGIN;
    doc.y = top + rowHeight;
  };

  const drawHeader = () => drawRow(header, true, COLORS.greenSoft);

  ensureSpace(doc, 46);
  drawHeader();
  for (const row of body) {
    // Repeat the header row whenever the table continues on a new page.
    if (doc.y + measureRow(row, FONT.body) > doc.page.height - PAGE_MARGIN - FOOTER_SPACE) {
      doc.addPage();
      drawHeader();
    }
    drawRow(row, false);
  }
  doc.x = PAGE_MARGIN;
  doc.moveDown(0.7);
}

function renderBlocks(doc: Doc, blocks: Block[]) {
  for (const block of blocks) {
    switch (block.type) {
      case 'heading':
        drawHeading(doc, block.text, block.level);
        break;
      case 'paragraph': {
        ensureSpace(doc, Math.min(measuredHeight(doc, block.content, doc.page.width - PAGE_MARGIN * 2), 44) + 8);
        drawRichText(doc, block.content, { x: PAGE_MARGIN, width: doc.page.width - PAGE_MARGIN * 2 });
        doc.moveDown(6 / LEADING);
        break;
      }
      case 'quote':
        drawCallout(doc, block.blocks);
        break;
      case 'list':
        drawList(doc, block);
        break;
      case 'table':
        drawTable(doc, block.head, block.rows);
        break;
      case 'rule':
        doc.moveDown(0.4);
        doc.save().strokeColor(COLORS.line).lineWidth(0.8);
        doc.moveTo(PAGE_MARGIN, doc.y).lineTo(doc.page.width - PAGE_MARGIN, doc.y).stroke();
        doc.restore();
        doc.moveDown(0.6);
        break;
    }
  }
}

function addFooters(doc: Doc) {
  const range = doc.bufferedPageRange();
  const lastPage = range.start + range.count - 1;
  const bottom = doc.page.height - PAGE_MARGIN;
  for (let index = range.start; index <= lastPage; index += 1) {
    doc.switchToPage(index);
    doc.save();
    doc.strokeColor(COLORS.line).lineWidth(0.7);
    doc.moveTo(PAGE_MARGIN, bottom - 14).lineTo(doc.page.width - PAGE_MARGIN, bottom - 14).stroke();
    doc.font(FONT.body).fontSize(7.5).fillColor(COLORS.muted);
    doc.text('IHTCMS governance library | Working draft - not adopted policy', PAGE_MARGIN, bottom - 9, {
      width: doc.page.width - PAGE_MARGIN * 2 - 70,
      lineBreak: false,
    });
    doc.text(`${index + 1} / ${range.count}`, doc.page.width - PAGE_MARGIN - 70, bottom - 9, {
      width: 70,
      align: 'right',
      lineBreak: false,
    });
    doc.restore();
  }
}

function addMasthead(doc: Doc, subtitle: string) {
  const top = PAGE_MARGIN;
  doc.font(FONT.bold).fontSize(7.8).fillColor(COLORS.green);
  doc.text('IHTCMS  |  GOVERNANCE LIBRARY', PAGE_MARGIN, top, { characterSpacing: 1, lineBreak: false });
  doc.font(FONT.bold).fontSize(8.6).fillColor(COLORS.muted);
  doc.text(safeText(subtitle), PAGE_MARGIN, top + 13, {
    width: doc.page.width - PAGE_MARGIN * 2,
    lineBreak: false,
  });
  doc.x = PAGE_MARGIN;
  doc.y = top + 34;
}

export type GovernancePdfOptions = {
  /** Line shown under the masthead, e.g. "Editable governance draft". */
  subtitle: string;
};

/** Render governance Markdown into a print-ready A4 PDF. */
export function renderGovernancePdf(markdown: string, options: GovernancePdfOptions): Promise<Buffer> {
  const blocks = parseMarkdown(markdown);
  const title = markdownTitle(blocks, 'Governance document');

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
    bufferPages: true,
    info: {
      Title: safeText(title),
      Author: 'IHTCMS',
      Subject: 'IHTCMS governance document (working draft)',
      Creator: 'IHTCMS governance library',
      Keywords: 'governance, church, IHTCMS, draft',
    },
  });

  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  addMasthead(doc, options.subtitle);
  renderBlocks(doc, blocks);
  addFooters(doc);
  doc.end();

  return finished;
}

/** Directory that holds the editable governance Markdown sources. */
const GOVERNANCE_SOURCE_DIR = path.join(process.cwd(), 'public', 'governance');

/** Read a governance Markdown file from disk and return it as a PDF. */
export async function governancePdfFromFile(markdownFile: string, options: GovernancePdfOptions): Promise<Buffer> {
  const markdown = await fs.readFile(path.join(GOVERNANCE_SOURCE_DIR, markdownFile), 'utf8');
  return renderGovernancePdf(markdown, options);
}
