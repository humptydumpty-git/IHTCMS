import { NextResponse } from 'next/server';
import { GOVERNANCE_DOCUMENTS, GOVERNANCE_PACKAGE } from '@/lib/governance/documents';
import { governancePdfFromFile } from '@/lib/governance/pdf';
import { createZip, type ZipEntry } from '@/lib/governance/zip';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Build a ZIP with the PDF version of every governance document. */
export async function GET() {
  try {
    const entries: ZipEntry[] = await Promise.all(
      GOVERNANCE_DOCUMENTS.map(async (document) => {
        const pdf = await governancePdfFromFile(document.markdownFile, { subtitle: document.title });
        return { name: document.pdfFileName, data: new Uint8Array(pdf) };
      }),
    );

    const zip = createZip(entries);

    return new NextResponse(new Uint8Array(zip), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(zip.byteLength),
        'Content-Disposition': `attachment; filename="${GOVERNANCE_PACKAGE.pdfZipFileName}"`,
        'Cache-Control': 'private, max-age=0, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Failed to build the governance PDF package', error);
    return NextResponse.json({ error: 'Unable to build the PDF package.' }, { status: 500 });
  }
}
