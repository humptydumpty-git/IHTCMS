import { ChurchApp } from '@/components/ChurchApp';
import { ProductionChurchApp } from '@/components/ProductionChurchApp';
import { hasSupabaseConfig } from '@/lib/supabase';

export default function HomePage() {
  if (hasSupabaseConfig()) return <ProductionChurchApp />;
  if (process.env.NODE_ENV === 'production') {
    return (
      <main className="auth-screen">
        <section className="auth-card auth-message">
          <div className="auth-brand"><span className="auth-brand-icon">✦</span><div><strong>IHTCMS</strong><small>CHURCH MANAGEMENT</small></div></div>
          <span className="auth-eyebrow">PRODUCTION SETUP</span>
          <h1>Secure connection required</h1>
          <p className="auth-intro">IHTCMS is not configured with its Supabase project URL and publishable key yet. Demo data has been disabled in production.</p>
        </section>
      </main>
    );
  }
  return <ChurchApp />;
}
