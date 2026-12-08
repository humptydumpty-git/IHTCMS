'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff, ShieldCheck } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import type { IhtcmsSupabaseClient } from '@/lib/supabase';

function decodeApplicationServerKey(value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = window.atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0)).buffer as ArrayBuffer;
}

export function PushNotificationButton({ client, churchId }: { client: IhtcmsSupabaseClient; churchId: string }) {
  const [open, setOpen] = useState(false);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('unsupported');
  const [subscribed, setSubscribed] = useState(false);
  const [isAppleMobile, setIsAppleMobile] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    const refresh = async () => {
      const canPush = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
      if (!active) return;
      setSupported(canPush);
      if (!canPush) return;
      setPermission(Notification.permission);
      const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsAppleMobile(appleMobile);
      setIsStandalone(standalone);
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        const existing = await registration.pushManager.getSubscription();
        if (!active) return;
        setSubscribed(Boolean(existing));
        if (existing) {
          const json = existing.toJSON();
          const keys = json.keys;
          if (keys?.p256dh && keys.auth) {
            const { error: syncError } = await (client as any).rpc('save_push_subscription', {
              _church_id: churchId,
              _endpoint: existing.endpoint,
              _p256dh: keys.p256dh,
              _auth: keys.auth,
            });
            if (syncError && active) setError('This device is subscribed, but IHTCMS could not refresh its secure registration. Try again while online.');
          }
        }
      } catch {
        if (active) setError('The app notification worker could not be prepared. Check your connection and retry.');
      }
    };
    void refresh();
    return () => { active = false; };
  }, [client, churchId, open]);

  const enable = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('This browser does not support web push notifications. Try installing IHTCMS in a current version of Chrome, Edge, Firefox or Safari.');
      }
      if (isAppleMobile && !isStandalone) {
        throw new Error('On iPhone or iPad, first add IHTCMS to the Home Screen and open the installed app. Web push needs iOS/iPadOS 16.4 or later.');
      }
      const publicKey = process.env.NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY;
      if (!publicKey) throw new Error('Push delivery is not configured for this deployment yet. Ask the IHTCMS administrator to finish notification setup.');
      const currentPermission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
      setPermission(currentPermission);
      if (currentPermission !== 'granted') throw new Error(currentPermission === 'denied' ? 'Notifications are blocked for this site. Allow them in your browser or device settings, then try again.' : 'Notification permission was not granted. You can opt in later from this panel.');

      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      let subscription = await registration.pushManager.getSubscription();
      const wasAlreadySubscribed = Boolean(subscription);
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeApplicationServerKey(publicKey),
        });
      }
      const keys = subscription.toJSON().keys;
      if (!keys?.p256dh || !keys.auth) throw new Error('The browser did not provide a valid push subscription. Refresh this page and try again.');
      const { error: saveError } = await (client as any).rpc('save_push_subscription', {
        _church_id: churchId,
        _endpoint: subscription.endpoint,
        _p256dh: keys.p256dh,
        _auth: keys.auth,
      });
      if (saveError) {
        if (!wasAlreadySubscribed) await subscription.unsubscribe();
        throw new Error('IHTCMS could not securely save this device subscription. Check your connection and active church access, then retry.');
      }
      setSubscribed(true);
      setMessage('Push notifications are enabled on this device. You can turn them off here at any time.');
    } catch (enableError) {
      setError(enableError instanceof Error ? enableError.message : 'Push notifications could not be enabled.');
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        const { error: removeError } = await (client as any).rpc('remove_push_subscription', {
          _church_id: churchId,
          _endpoint: subscription.endpoint,
        });
        if (removeError) throw new Error('IHTCMS could not remove this device from the secure notification list. Try again while online.');
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      setMessage('Push notifications have been turned off on this device.');
    } catch (disableError) {
      setError(disableError instanceof Error ? disableError.message : 'This device could not be unsubscribed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button className="topbar-notice icon-button" onClick={() => { setError(''); setMessage(''); setOpen(true); }} aria-label="Manage push notifications" title="Manage push notifications"><Bell size={18} /></button>
      <Modal open={open} title="Push notifications" description="Choose whether this device receives updates for the church roles you have been assigned." onClose={() => setOpen(false)} size="sm" footer={<Button variant="secondary" onClick={() => setOpen(false)}>Close</Button>}>
        <div className="push-notification-panel">
          <div className="push-notification-summary"><span className="push-notification-icon"><Bell size={19} /></span><div><strong>{subscribed ? 'This device is opted in' : 'Your choice, on this device'}</strong><p>Only selected-role announcements and programme reminders are sent. IHTCMS stores the device subscription securely and does not change your shared Supabase sign-in.</p></div></div>
          {supported === false && <p className="push-notification-message" role="status">This browser does not support web push notifications. You can still install IHTCMS and see the login briefing.</p>}
          {permission === 'denied' && <p className="push-notification-message" role="status">Notifications are blocked by your browser or device. Change the permission in site settings before opting in.</p>}
          {isAppleMobile && !isStandalone && <p className="push-notification-message" role="status">On iPhone/iPad, add IHTCMS to your Home Screen and open it there before enabling push (iOS/iPadOS 16.4+).</p>}
          {message && <p className="push-notification-success" role="status"><ShieldCheck size={16} />{message}</p>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          {supported !== false && (subscribed
            ? <Button variant="danger" disabled={busy} onClick={() => void disable()}><BellOff size={16} />{busy ? 'Turning off…' : 'Turn off on this device'}</Button>
            : <Button disabled={busy || supported === null} onClick={() => void enable()}><Bell size={16} />{busy ? 'Enabling…' : 'Enable push notifications'}</Button>)}
          <p className="push-notification-privacy">Push permission is asked for only after you press Enable. You can revoke it in IHTCMS or in your browser/device settings.</p>
        </div>
      </Modal>
    </>
  );
}
