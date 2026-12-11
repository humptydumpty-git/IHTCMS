'use client';

import { BookOpen, Download, ExternalLink, FileText, Package, ShieldCheck } from 'lucide-react';
import { PageHeading } from '@/components/ui';

const relatedLegalDocuments = [
  { href: '/privacy', shortTitle: 'Privacy notice' },
  { href: '/terms', shortTitle: 'Website terms' },
];

type GovernanceDocument = {
  title: string;
  description: string;
  /** Opens the generated PDF in the browser's PDF viewer. */
  viewHref: string;
  /** Forces a PDF download. */
  downloadHref: string;
  label: string;
  icon: typeof BookOpen;
};

const documents: GovernanceDocument[] = [
  {
    title: 'Church Constitution',
    description: 'Editable framework for the Church’s identity, spiritual foundations, membership, leadership structures, meetings, finance, safeguarding and amendments.',
    viewHref: '/api/governance/constitution?inline=1',
    downloadHref: '/api/governance/constitution',
    label: 'GOVERNANCE DRAFT',
    icon: BookOpen,
  },
  {
    title: 'Ethics & Code of Conduct',
    description: 'Shared standards for members, pastors, workers, volunteers, spiritual leaders, ministries, councils and Church foundations.',
    viewHref: '/api/governance/ethics-code-of-conduct?inline=1',
    downloadHref: '/api/governance/ethics-code-of-conduct',
    label: 'PEOPLE & SAFEGUARDING',
    icon: ShieldCheck,
  },
  {
    title: 'Church Management System Recommendations',
    description: 'Practical guidance for church leaders on access, privacy, safeguarding, finance controls, inventory, backups, training and rollout.',
    viewHref: '/api/governance/system-recommendations?inline=1',
    downloadHref: '/api/governance/system-recommendations',
    label: 'LEADERSHIP ROADMAP',
    icon: FileText,
  },
  {
    title: 'IHTCMS Architecture & Recommendations',
    description: 'Technical overview of IHTCMS modules, data boundaries, role controls, rollout status and recommended next steps.',
    viewHref: '/api/governance/ihtcms-recommendations?inline=1',
    downloadHref: '/api/governance/ihtcms-recommendations',
    label: 'SYSTEM DESIGN & ROLLOUT',
    icon: FileText,
  },
];

export function Governance() {
  return (
    <div className="module-page governance-page">
      <PageHeading
        eyebrow="CHURCH LEADERSHIP & SHARED DOCUMENTS"
        title="Governance"
        description="A shared library for Church governance drafts, ethical standards and system recommendations. Every file opens and downloads as a PDF. Available to every signed-in church role."
        action={
          <div className="governance-heading-actions">
            <a className="button button-primary button-md governance-download-all" href="/api/governance/package" download="IHTCMS-Governance-Package-PDF.zip">
              <Package size={16} /> Download all PDFs
            </a>
            <a className="button button-soft button-md governance-download-all" href="/governance/IHTCMS-Governance-Package.zip" download="IHTCMS-Governance-Package.zip">
              <Download size={16} /> Editable Markdown
            </a>
          </div>
        }
      />

      <aside className="settings-banner governance-banner">
        <span><ShieldCheck size={21} /></span>
        <div>
          <strong>Working drafts &amp; recommendations — not adopted policy</strong>
          <p>Fill in the Church’s legal name, jurisdiction, denomination or independent status, statement of faith and approval details. Have church leadership and qualified local counsel review the documents before adoption.</p>
        </div>
      </aside>

      <section className="governance-document-grid" aria-label="Governance documents">
        {documents.map((document) => {
          const Icon = document.icon;
          return (
            <article className="governance-document-card" key={document.downloadHref}>
              <div className="governance-document-topline">
                <span className="governance-document-icon"><Icon size={20} /></span>
                <span className="governance-document-label">{document.label}</span>
              </div>
              <div className="governance-document-copy">
                <h2>{document.title}</h2>
                <p>{document.description}</p>
              </div>
              <div className="governance-document-footer">
                <span>PDF document</span>
                <div className="governance-document-actions">
                  <a className="button button-secondary button-sm" href={document.viewHref} target="_blank" rel="noreferrer" aria-label={`Open ${document.title} as a PDF`}>
                    <ExternalLink size={14} /> View
                  </a>
                  <a className="button button-soft button-sm" href={document.downloadHref} aria-label={`Download ${document.title} as a PDF`}>
                    <Download size={14} /> Download PDF
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <section className="governance-related-links" aria-labelledby="governance-legal-heading">
        <div>
          <span className="governance-related-icon"><ShieldCheck size={18} /></span>
          <div>
            <h2 id="governance-legal-heading">Privacy &amp; website terms</h2>
            <p>Review the public-facing privacy notice and website terms alongside the internal governance drafts.</p>
          </div>
        </div>
        <nav aria-label="Privacy and terms documents">
          {relatedLegalDocuments.map((document) => (
            <a key={document.href} href={document.href} target="_blank" rel="noreferrer">{document.shortTitle}<ExternalLink size={13} /></a>
          ))}
        </nav>
      </section>

      <p className="governance-storage-note"><FileText size={15} /> Every governance file is generated as a PDF for reading, printing and sharing. Editable Markdown copies are still available in the full package. Changes made to a downloaded file are not saved back into IHTCMS.</p>
    </div>
  );
}
