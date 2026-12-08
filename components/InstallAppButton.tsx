'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Modal } from '@/components/ui';

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }> };

export function InstallAppButton() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [isAppleMobile, setIsAppleMobile] = useState(false);

  useEffect(() => {
    const checkInstalled = () => setInstalled(window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    checkInstalled();
    setIsAppleMobile(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => { setInstalled(true); setPrompt(null); setShowHelp(false); };
    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (installed) return null;

  const install = async () => {
    if (!prompt) { setShowHelp(true); return; }
    await prompt.prompt();
    const choice = await prompt.userChoice;
    setPrompt(null);
    if (choice.outcome === 'accepted') setInstalled(true);
  };

  return (
    <>
      <Button className="install-app-button" variant="secondary" size="sm" onClick={() => void install()} title="Install IHTCMS on this device"><Download size={15} /><span>Install app</span></Button>
      <Modal open={showHelp} title="Install IHTCMS" description="Add IHTCMS to your device's Home Screen or app launcher for a focused, app-like experience." onClose={() => setShowHelp(false)} size="sm" footer={<Button onClick={() => setShowHelp(false)}>Got it</Button>}>
        {isAppleMobile ? <ol className="install-help-list"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose <strong>Add to Home Screen</strong>, then confirm.</li><li>Open IHTCMS from the new Home Screen icon.</li></ol> : <ol className="install-help-list"><li>Open the browser menu (⋮ or the share/menu icon).</li><li>Choose <strong>Install app</strong>, <strong>Install IHTCMS</strong> or <strong>Add to Home Screen</strong>.</li><li>Confirm the prompt to pin IHTCMS to your device.</li></ol>}
        <p className="install-help-note">Installation is supported on laptops, phones and tablets. Push notifications on iPhone and iPad require iOS/iPadOS 16.4 or later and the installed Home Screen app.</p>
      </Modal>
    </>
  );
}
