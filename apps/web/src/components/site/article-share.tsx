'use client';
import { Link2, Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import { FacebookIcon, TelegramIcon } from '@/components/ui/brand-icons';
import { cn } from '@/lib/utils';

/** Share row: native share sheet (phones), Facebook, Telegram and copy link. */
export function ArticleShare({ title, className }: { title: string; className?: string }) {
  const t = useTranslations('learn');
  const [url, setUrl] = React.useState('');
  const [canNative, setCanNative] = React.useState(false);
  React.useEffect(() => { setUrl(window.location.href); setCanNative(typeof navigator.share === 'function'); }, []);
  const btn = 'grid size-10 place-items-center rounded-full border border-line bg-white text-ink transition hover:border-brand-300 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';
  const enc = encodeURIComponent;
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} role="group" aria-label={t('share')}>
      {canNative && (
        <button type="button" className={btn} onClick={() => navigator.share({ title, url }).catch(() => undefined)} aria-label={t('share')} title={t('share')}>
          <Share2 className="size-4" aria-hidden />
        </button>
      )}
      <a className={btn} href={`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`} target="_blank" rel="noopener noreferrer" aria-label={t('shareOn', { site: 'Facebook' })} title="Facebook">
        <FacebookIcon className="size-4" />
      </a>
      <a className={btn} href={`https://t.me/share/url?url=${enc(url)}&text=${enc(title)}`} target="_blank" rel="noopener noreferrer" aria-label={t('shareOn', { site: 'Telegram' })} title="Telegram">
        <TelegramIcon className="size-4" />
      </a>
      <button type="button" className={btn} onClick={async () => { await navigator.clipboard.writeText(url); toast.success(t('linkCopied')); }} aria-label={t('copyLink')} title={t('copyLink')}>
        <Link2 className="size-4" aria-hidden />
      </button>
    </div>
  );
}
