'use client';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { usePathname } from '@/i18n/navigation';

const RAW_ID = process.env.NEXT_PUBLIC_GA_ID ?? '';
const GA_ID = /^G-[A-Z0-9]+$/.test(RAW_ID) ? RAW_ID : null;
/** Never measured: staff and account pages, and password-reset links (their URL holds a secret token). */
const PRIVATE = /^\/(admin|dashboard|account|reset-password)(\/|$)/;

declare global {
  interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
}

/** Address without its query string (it can hold searches or tokens), except campaign tags. */
function cleanUrl(href: string) {
  if (!href) return '';
  const u = new URL(href);
  const utm = [...u.searchParams].filter(([k]) => k.startsWith('utm_'));
  return u.origin + u.pathname + (utm.length ? `?${new URLSearchParams(utm)}` : '');
}

/** Counts public page views in Google Analytics 4. Does nothing unless NEXT_PUBLIC_GA_ID is set at build time. */
export function GoogleAnalytics() {
  const pathname = usePathname();
  const locale = useLocale();
  React.useEffect(() => {
    if (!GA_ID) return;
    const isPrivate = PRIVATE.test(pathname);
    (window as unknown as Record<string, unknown>)[`ga-disable-${GA_ID}`] = isPrivate;
    if (isPrivate) return;
    const page = { page_location: cleanUrl(window.location.href), page_referrer: cleanUrl(document.referrer) };
    if (!window.gtag) {
      window.dataLayer = window.dataLayer ?? [];
      // gtag.js only understands the `arguments` object, not an array.
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
      window.gtag('js', new Date());
      window.gtag('set', page);
      window.gtag('config', GA_ID, { send_page_view: false });
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
      document.head.appendChild(s);
    } else window.gtag('set', page);
    window.gtag('event', 'page_view', page);
  }, [pathname, locale]);
  return null;
}
