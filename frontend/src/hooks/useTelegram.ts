import { useEffect, useState, useCallback, useRef } from 'react';

export interface TelegramProfile {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  is_premium?: boolean;
}

export function useTelegram() {
  const [tg, setTg] = useState<any>(null);
  const [user, setUser] = useState<TelegramProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [initData, setInitData] = useState<string>('');
  const [isDark, setIsDark] = useState<boolean>(true);

  const fullscreenRequested = useRef(false);

  useEffect(() => {
    const webapp = (window as any).Telegram?.WebApp;
    setReady(true);
    if (webapp) {
      // Match the native bars to the WebView, including during overscroll.
      const ink = getComputedStyle(document.documentElement).getPropertyValue('--shop-ink').trim();
      if (ink) {
        if (webapp.isVersionAtLeast?.('6.1')) webapp.setBackgroundColor?.(ink);
        if (webapp.isVersionAtLeast?.('6.9')) webapp.setHeaderColor?.(ink);
        if (webapp.isVersionAtLeast?.('7.10')) webapp.setBottomBarColor?.(ink);
      }
      webapp.ready();
      if (!webapp.isFullscreen && !fullscreenRequested.current) {
        webapp.expand();
        if (webapp.platform !== 'unknown' && webapp.isVersionAtLeast?.('8.0') && webapp.requestFullscreen) {
          fullscreenRequested.current = true;
          webapp.requestFullscreen();
        }
      }
      setTg(webapp);
      setInitData(webapp.initData || '');
      setUser(webapp.initDataUnsafe?.user || null);
      setIsDark(webapp.colorScheme === 'dark');

      const handleTheme = () => {
        setIsDark(webapp.colorScheme === 'dark');
      };
      webapp.onEvent('themeChanged', handleTheme);
      return () => {
        webapp.offEvent('themeChanged', handleTheme);
      };
    }
  }, []);

  const haptic = useCallback(
    (style: 'light' | 'medium' | 'heavy' = 'light') => {
      try {
        tg?.HapticFeedback?.impactOccurred(style);
      } catch (e) {
        // Ignore if unsupported
      }
    },
    [tg]
  );

  const hapticNotification = useCallback(
    (type: 'error' | 'success' | 'warning' = 'success') => {
      try {
        tg?.HapticFeedback?.notificationOccurred(type);
      } catch (e) {
        // Ignore
      }
    },
    [tg]
  );

  const openLink = useCallback(
    (url: string) => {
      if (tg?.openTelegramLink && url.includes('t.me/')) {
        tg.openTelegramLink(url);
      } else if (tg?.openLink) {
        tg.openLink(url);
      } else {
        window.open(url, '_blank');
      }
    },
    [tg]
  );

  return {
    tg,
    user,
    ready,
    initData,
    isDark,
    haptic,
    hapticNotification,
    openLink,
  };
}
