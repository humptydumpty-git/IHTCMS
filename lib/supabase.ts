import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type IhtcmsSupabaseClient = SupabaseClient<any, 'ihtcms'>;

let browserClient: IhtcmsSupabaseClient | null = null;

export function hasSupabaseConfig(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function getSupabaseClient(): IhtcmsSupabaseClient {
  if (browserClient) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error('Supabase is not configured. Add the project URL and publishable key to the deployment environment.');
  }

  browserClient = createClient<any, 'ihtcms'>(url, publishableKey, {
    db: { schema: 'ihtcms' },
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  });
  return browserClient;
}
