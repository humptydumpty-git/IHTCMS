import { NextResponse } from 'next/server';
import { findGovernanceDocument } from '@/lib/governance/documents';
import { governancePdfFromFile } from '@/lib/governance/pdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const document = findGovernanceDocument(slug);

  if (!document) {
    return NextResponse.json({ error: 'Governance document not found' }, { status: 404 });
  }

  try {
    const pdf = await governancePdfFromFile(document.markdownFile, {
      subtitle: document.title,
    });

    const inline = new URL(request.url).searchParams.get('inline') === '1';
    const body = new Uint8Array(pdf);

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(pdf.byteLength),
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${document.pdfFileName}"`,
        'Cache-Control': 'private, max-age=0, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Failed to render governance PDF', error);
    return NextResponse.json({ error: 'Unable to generate the PDF for this document.' }, { status: 500 });
  }
}
