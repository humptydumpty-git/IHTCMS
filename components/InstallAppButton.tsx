'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Modal } from '@/components/ui';

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }> };
const INSTALL_DISMISSAL_KEY = 'ihtcms-install-dismissed-until';
const DISMISSAL_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

function dismissedRecently(): boolean {
  try {
    const until = Number(window.localStorage.getItem(INSTALL_DISMISSAL_KEY));
    if (until > Date.now()) return true;
    window.localStorage.removeItem(INSTALL_DISMISSAL_KEY);
  } catch {
    // A blocked preference store should not prevent an explicit install action.
  }
  return false;
}

export function InstallAppButton() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [isAppleMobile, setIsAppleMobile] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const checkInstalled = () => setInstalled(window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    checkInstalled();
    setDismissed(dismissedRecently());
    setIsAppleMobile(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    const handlePrompt = (event: Event) => {
      event.preventDefault();
      const installEvent = event as InstallPromptEvent;
      if (dismissedRecently()) {
        setPrompt(null);
        setDismissed(true);
      } else {
        setPrompt(installEvent);
        setDismissed(false);
      }
    };
    const handleInstalled = () => {
      setInstalled(true);
      setPrompt(null);
      setShowHelp(false);
      setDismissed(false);
      try { window.localStorage.removeItem(INSTALL_DISMISSAL_KEY); } catch { /* Preference cleanup is best-effort. */ }
    };
    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (installed || dismissed || (!prompt && !isAppleMobile)) return null;

  const install = async () => {
    if (!prompt) { setShowHelp(true); return; }
    const installEvent = prompt;
    setPrompt(null);
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
        setShowHelp(false);
      } else {
        try { window.localStorage.setItem(INSTALL_DISMISSAL_KEY, String(Date.now() + DISMISSAL_PERIOD_MS)); } catch { /* Keep this dismissal for the current page session. */ }
        setDismissed(true);
      }
    } catch {
      if (isAppleMobile) setShowHelp(true);
    }
  };

  return (
    <>
      <Button className="install-app-button" variant="secondary" size="sm" onClick={() => void install()} title="Install IHTCMS on this device"><Download size={15} /><span>Install app</span></Button>
      <Modal open={showHelp} title="Install IHTCMS" description="Add IHTCMS to your device's Home Screen or app launcher for an optional app-like experience." onClose={() => setShowHelp(false)} size="sm" footer={<Button onClick={() => setShowHelp(false)}>Got it</Button>}>
        {isAppleMobile ? <ol className="install-help-list"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose <strong>Add to Home Screen</strong>, then confirm.</li><li>Open IHTCMS from the new Home Screen icon.</li></ol> : <ol className="install-help-list"><li>Open the browser menu (⋮ or the share/menu icon).</li><li>Choose <strong>Install app</strong>, <strong>Install IHTCMS</strong> or <strong>Add to Home Screen</strong>.</li><li>Confirm the prompt to pin IHTCMS to your device.</li></ol>}
        <p className="install-help-note">Installation is optional. It does not change your account or the church data permissions assigned to you.</p>
      </Modal>
    </>
  );
}
