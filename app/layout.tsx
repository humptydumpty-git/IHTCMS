import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'IHTCMS · Church Management',
  description: 'A calm, practical workspace for church membership, attendance, programmes, finance and sermons.',
  applicationName: 'IHTCMS',
};

export const viewport: Viewport = { themeColor: '#f6f7f4' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
