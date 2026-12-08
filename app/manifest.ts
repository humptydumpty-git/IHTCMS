import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'In His Time Ministry Church Management System',
    short_name: 'IHTCMS',
    description: 'A secure church workspace for people, programmes and ministry operations.',
    start_url: '/?source=installed-app',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    theme_color: '#14543f',
    background_color: '#f5f7f4',
    categories: ['productivity', 'lifestyle'],
    icons: [
      { src: '/icons/ihtcms-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/ihtcms-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/ihtcms-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
