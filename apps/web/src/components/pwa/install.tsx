'use client';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { usePathname } from '@/i18n/navigation';

/** Chrome, Edge and Samsung Internet only; not in TypeScript's DOM types. */
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

/** 'prompt': the browser can install it now. 'ios': only by hand, through the Share menu. null: installed or not possible. */
type InstallMode = 'prompt' | 'ios' | null;

let pending: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

// Listen as soon as this file loads: the browser may send the event before the page is ready.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button
    pending = e as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => { pending = null; installed = true; notify(); });
}

function currentMode(): InstallMode {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (installed || nav.standalone || window.matchMedia('(display-mode: standalone)').matches) return null;
  if (pending) return 'prompt';
  // iPads present themselves as a Mac with a touch screen.
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1) ? 'ios' : null;
}

function useInstall() {
  const mode = React.useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, currentMode, () => null);
  const install = async () => {
    const e = pending;
    if (!e) return false;
    await e.prompt();
    const { outcome } = await e.userChoice;
    pending = null; // a prompt can be used once; the browser sends a new event later
    notify();
    return outcome === 'accepted';
  };
  return { mode, install };
}

function IosSteps() {
  const t = useTranslations('pwa');
  return (
    <ol className="space-y-1.5 text-sm text-ink-muted">
      <li className="flex items-center gap-2"><Share className="size-4 shrink-0 text-brand-700" aria-hidden />{t('iosStep1')}</li>
      <li className="flex items-center gap-2"><PlusSquare className="size-4 shrink-0 text-brand-700" aria-hidden />{t('iosStep2')}</li>
    </ol>
  );
}

/** Footer link: stays available after the card below was closed. Hidden when installing is not possible. */
export function InstallLink({ className }: { className?: string }) {
  const t = useTranslations('pwa');
  const { mode, install } = useInstall();
  const [open, setOpen] = React.useState(false);
  if (!mode) return null;
  return (
    <div className="mt-4">
      <button type="button" aria-expanded={mode === 'ios' ? open : undefined} onClick={() => { if (mode === 'ios') setOpen((o) => !o); else void install(); }} className={className}>
        <Download className="size-4" aria-hidden />{t('install')}
      </button>
      {mode === 'ios' && open && <div className="mt-3"><IosSteps /></div>}
    </div>
  );
}

const DISMISSED = 'eco.install.dismissed';
const VIEWS = 'eco.install.views';
const ASK_AGAIN_AFTER = 60 * 86_400_000; // 60 days
const NO_CARD = /^\/(admin|dashboard|account|login|register|forgot-password|reset-password|map)(\/|$)/;

/** Small card on phones, from the second page of a visit. Closing it hides it for 60 days. */
export function InstallCard() {
  const t = useTranslations('pwa');
  const pathname = usePathname();
  const { mode, install } = useInstall();
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    try {
      const views = Number(sessionStorage.getItem(VIEWS) ?? 0) + 1;
      sessionStorage.setItem(VIEWS, String(views));
      setReady(views > 1 && Date.now() - Number(localStorage.getItem(DISMISSED) ?? 0) > ASK_AGAIN_AFTER);
    } catch { /* storage blocked: never show the card */ }
  }, [pathname]);

  const dismiss = () => {
    setReady(false);
    try { localStorage.setItem(DISMISSED, String(Date.now())); } catch { /* storage blocked */ }
  };
  if (!mode || !ready || NO_CARD.test(pathname)) return null;
  return (
    <section aria-label={t('install')} className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[950] rounded-lg border border-line bg-white p-4 shadow-pop md:hidden">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={44} height={44} className="size-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t('title')}</p>
          <p className="mt-0.5 text-sm text-ink-muted">{t('text')}</p>
        </div>
        <button type="button" onClick={dismiss} aria-label={t('notNow')} className="-mt-2 -mr-2 grid size-10 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-sand-100"><X className="size-4" aria-hidden /></button>
      </div>
      <div className="mt-3">
        {mode === 'ios' ? <IosSteps /> : <Button className="w-full" onClick={() => void install().then((ok) => { if (!ok) dismiss(); })}><Download aria-hidden />{t('install')}</Button>}
      </div>
    </section>
  );
}
