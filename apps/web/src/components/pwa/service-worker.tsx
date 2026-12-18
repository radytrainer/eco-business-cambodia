'use client';
import { WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';

const subscribe = (f: () => void) => {
  window.addEventListener('online', f);
  window.addEventListener('offline', f);
  return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
};

/** Starts the service worker (public/sw.js) and says so when the connection is lost. */
export function ServiceWorker() {
  const t = useTranslations('pwa');
  const online = React.useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  React.useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    // In development saved files would hide code changes, so remove a worker left by a production build on this address.
    if (process.env.NODE_ENV !== 'production') void navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => void r.unregister()));
    else void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => undefined);
  }, []);
  return (
    <div role="status">
      {!online && <p className="flex items-center justify-center gap-2 bg-ink px-4 py-2 text-center text-sm text-white"><WifiOff className="size-4 shrink-0" aria-hidden />{t('offline')}</p>}
    </div>
  );
}
