/**
 * Registry of the governance documents shown in the Governance module.
 *
 * The Markdown source stays the single source of truth (editable drafts); the
 * PDF version is generated on demand from these files.
 */

export type GovernanceDocument = {
  /** URL-safe identifier used in `/api/governance/[slug]`. */
  slug: string;
  title: string;
  description: string;
  /** Markdown file name inside `public/governance`. */
  markdownFile: string;
  /** PDF file name offered to the browser. */
  pdfFileName: string;
  label: string;
  icon: 'book' | 'shield' | 'file';
};

export const GOVERNANCE_DOCUMENTS: GovernanceDocument[] = [
  {
    slug: 'constitution',
    title: 'Church Constitution',
    description: 'Editable framework for the Church’s identity, spiritual foundations, membership, leadership structures, meetings, finance, safeguarding and amendments.',
    markdownFile: 'constitution-draft.md',
    pdfFileName: 'church-constitution-draft.pdf',
    label: 'GOVERNANCE DRAFT',
    icon: 'book',
  },
  {
    slug: 'ethics-code-of-conduct',
    title: 'Ethics & Code of Conduct',
    description: 'Shared standards for members, pastors, workers, volunteers, spiritual leaders, ministries, councils and Church foundations.',
    markdownFile: 'ethics-code-of-conduct-draft.md',
    pdfFileName: 'church-ethics-and-code-of-conduct-draft.pdf',
    label: 'PEOPLE & SAFEGUARDING',
    icon: 'shield',
  },
  {
    slug: 'system-recommendations',
    title: 'Church Management System Recommendations',
    description: 'Practical guidance for church leaders on access, privacy, safeguarding, finance controls, inventory, backups, training and rollout.',
    markdownFile: 'system-recommendations.md',
    pdfFileName: 'church-system-recommendations.pdf',
    label: 'LEADERSHIP ROADMAP',
    icon: 'file',
  },
  {
    slug: 'ihtcms-recommendations',
    title: 'IHTCMS Architecture & Recommendations',
    description: 'Technical overview of IHTCMS modules, data boundaries, role controls, rollout status and recommended next steps.',
    markdownFile: 'ihtcms-recommendations.md',
    pdfFileName: 'ihtcms-recommendations.pdf',
    label: 'SYSTEM DESIGN & ROLLOUT',
    icon: 'file',
  },
];

export const GOVERNANCE_PACKAGE = {
  /** Zip archive with the editable Markdown sources. */
  markdownZip: { href: '/governance/IHTCMS-Governance-Package.zip', fileName: 'IHTCMS-Governance-Package.zip' },
  /** Zip archive with the generated PDF copies. */
  pdfZipFileName: 'IHTCMS-Governance-Package-PDF.zip',
};

export function findGovernanceDocument(slug: string): GovernanceDocument | undefined {
  return GOVERNANCE_DOCUMENTS.find((document) => document.slug === slug);
}

export function governancePdfHref(document: Pick<GovernanceDocument, 'slug'>): string {
  return `/api/governance/${document.slug}`;
}
