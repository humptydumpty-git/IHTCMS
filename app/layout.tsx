import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PWAServiceWorker } from '@/components/PWAServiceWorker';

export const metadata: Metadata = {
  title: 'IHTCMS · Church Management',
  description: 'A calm, practical workspace for church membership, attendance, programmes, finance and sermons.',
  applicationName: 'IHTCMS',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'IHTCMS' },
  icons: {
    icon: [
      { url: '/icons/ihtcms-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/ihtcms-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/ihtcms-180.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = { themeColor: '#14543f', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><PWAServiceWorker />{children}</body></html>;
}
