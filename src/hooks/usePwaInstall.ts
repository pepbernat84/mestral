/**
 * src/hooks/usePwaInstall.ts
 * React hook to manage PWA installation lifecycle across Android, Windows, macOS, and iOS (Safari).
 */

import { useState, useEffect, useCallback } from 'react';
import { isDesktopApp } from '../services/native/desktop';
import { isNativeApp } from '../services/native/platform';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [canInstallDirectly, setCanInstallDirectly] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Check if app is already running in standalone / installed mode
    const checkStandalone = () => {
      const isStandaloneMode =
        isNativeApp() || // l'app de l'App Store ja està instal·lada
        isDesktopApp() || // l'app d'escriptori, també
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as any).standalone === true ||
        document.referrer.includes('android-app://');
      setIsStandalone(isStandaloneMode);
      if (isStandaloneMode) {
        setIsInstalled(true);
      }
    };

    checkStandalone();

    // Detect iOS devices (iPhone, iPad, iPod, or iPadOS masquerading as MacIntel with touch)
    const ua = window.navigator.userAgent.toLowerCase();
    const isAppleDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    setIsIOS(isAppleDevice);

    // Listen for the native beforeinstallprompt event (Chromium-based browsers)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const installEvent = e as BeforeInstallPromptEvent;
      setDeferredPrompt(installEvent);
      setCanInstallDirectly(true);
    };

    // Listen for app installed event
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setCanInstallDirectly(false);
      setIsInstallModalOpen(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Trigger installation or open guided modal
  const handleInstallClick = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
        }
        setDeferredPrompt(null);
        setCanInstallDirectly(false);
      } catch (err) {
        console.warn('[PWA] Error launching install prompt:', err);
        setIsInstallModalOpen(true);
      }
    } else {
      // For iOS, Safari, or browsers without beforeinstallprompt, show the guide modal
      setIsInstallModalOpen(true);
    }
  }, [deferredPrompt]);

  return {
    isStandalone,
    isInstalled,
    canInstallDirectly,
    isIOS,
    isInstallModalOpen,
    openInstallModal: () => setIsInstallModalOpen(true),
    closeInstallModal: () => setIsInstallModalOpen(false),
    handleInstallClick,
  };
}
