'use client';

import { useEffect } from 'react';

export function PWAServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error) => {
      console.warn('IHTCMS could not register its app worker.', error);
    });
  }, []);

  return null;
}
