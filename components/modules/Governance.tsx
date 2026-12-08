'use client';

import { BookOpen, Download, ExternalLink, FileText, ShieldCheck } from 'lucide-react';
import { PageHeading } from '@/components/ui';

const relatedLegalDocuments = [
  { href: '/privacy', shortTitle: 'Privacy notice' },
  { href: '/terms', shortTitle: 'Website terms' },
];

type GovernanceDocument = {
  title: string;
  description: string;
  href: string;
  downloadName: string;
  label: string;
  icon: typeof BookOpen;
};

const documents: GovernanceDocument[] = [
  {
    title: 'Church Constitution',
    description: 'Editable framework for the Church’s identity, spiritual foundations, membership, leadership structures, meetings, finance, safeguarding and amendments.',
    href: '/governance/constitution-draft.md',
    downloadName: 'church-constitution-draft.md',
    label: 'GOVERNANCE DRAFT',
    icon: BookOpen,
  },
  {
    title: 'Ethics & Code of Conduct',
    description: 'Shared standards for members, pastors, workers, volunteers, spiritual leaders, ministries, councils and Church foundations.',
    href: '/governance/ethics-code-of-conduct-draft.md',
    downloadName: 'church-ethics-and-code-of-conduct-draft.md',
    label: 'PEOPLE & SAFEGUARDING',
    icon: ShieldCheck,
  },
  {
    title: 'Church Management System Recommendations',
    description: 'Practical guidance for church leaders on access, privacy, safeguarding, finance controls, inventory, backups, training and rollout.',
    href: '/governance/system-recommendations.md',
    downloadName: 'church-system-recommendations.md',
    label: 'LEADERSHIP ROADMAP',
    icon: FileText,
  },
  {
    title: 'IHTCMS Architecture & Recommendations',
    description: 'Technical overview of IHTCMS modules, data boundaries, role controls, rollout status and recommended next steps.',
    href: '/governance/ihtcms-recommendations.md',
    downloadName: 'ihtcms-recommendations.md',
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
        description="A shared library for Church governance drafts, ethical standards and system recommendations. Available to every signed-in church role."
        action={
          <a className="button button-primary button-md governance-download-all" href="/governance/IHTCMS-Governance-Package.zip" download="IHTCMS-Governance-Package.zip">
            <Download size={16} /> Download all files
          </a>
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
            <article className="governance-document-card" key={document.href}>
              <div className="governance-document-topline">
                <span className="governance-document-icon"><Icon size={20} /></span>
                <span className="governance-document-label">{document.label}</span>
              </div>
              <div className="governance-document-copy">
                <h2>{document.title}</h2>
                <p>{document.description}</p>
              </div>
              <div className="governance-document-footer">
                <span>Editable Markdown file</span>
                <div className="governance-document-actions">
                  <a className="button button-secondary button-sm" href={document.href} target="_blank" rel="noreferrer" aria-label={`Open ${document.title}`}>
                    <ExternalLink size={14} /> View
                  </a>
                  <a className="button button-soft button-sm" href={document.href} download={document.downloadName} aria-label={`Download ${document.title}`}>
                    <Download size={14} /> Download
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

      <p className="governance-storage-note"><FileText size={15} /> Downloaded copies can be edited with a text or Markdown editor. Changes made to a downloaded file are not automatically saved back into IHTCMS.</p>
    </div>
  );
}
