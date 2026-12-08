import Link from 'next/link';
import type { ReactNode } from 'react';

export function LegalPage({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="legal-screen">
      <article className="legal-page">
        <header className="legal-navigation">
          <Link className="legal-brand" href="/" aria-label="Return to IHTCMS">
            <span className="legal-brand-mark" aria-hidden="true">IH</span>
            <span>IHTCMS · Church management</span>
          </Link>
          <nav className="legal-navigation-links" aria-label="Legal documents">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/">Sign in / workspace</Link>
          </nav>
        </header>
        <p className="legal-draft-label">DRAFT TEMPLATE · NOT YET APPROVED</p>
        <h1>{title}</h1>
        <p className="legal-lead">{description}</p>
        <aside className="legal-callout" aria-label="Review notice">
          <strong>Review before adoption</strong>
          <p>Replace every bracketed placeholder and confirm the facts for your church. This editable draft is not legal advice and should be reviewed by church leadership and qualified counsel for the applicable jurisdiction before it is treated as an approved policy or agreement.</p>
        </aside>
        <div className="legal-content">{children}</div>
        <footer className="legal-document-footer">
          <Link href="/">Return to IHTCMS</Link>
          <small>Owner: [Church legal name] · Effective date: [set after approval]</small>
        </footer>
      </article>
    </main>
  );
}
