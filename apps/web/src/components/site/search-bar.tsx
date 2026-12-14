'use client';
import { LocateFixed, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export function HeroSearch() {
  const t = useTranslations();
  const router = useRouter();
  const [q, setQ] = React.useState('');
  const [locating, setLocating] = React.useState(false);
  return (
    <form
      role="search"
      className="flex w-full max-w-2xl flex-col gap-2 rounded-lg bg-white p-2 shadow-pop sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `/directory?q=${encodeURIComponent(q.trim())}` : '/directory');
      }}
    >
      <label htmlFor="hero-q" className="sr-only">{t('common.search')}</label>
      <div className="flex flex-1 items-center gap-2 px-2">
        <Search className="size-5 text-ink-muted" aria-hidden />
        <input id="hero-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('common.searchPlaceholder')} className="h-11 w-full bg-transparent text-base outline-none placeholder:text-ink-muted" />
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="lg"
          loading={locating}
          onClick={() => {
            if (!navigator.geolocation) return;
            setLocating(true);
            navigator.geolocation.getCurrentPosition(
              (p) => router.push(`/directory?lat=${p.coords.latitude.toFixed(5)}&lng=${p.coords.longitude.toFixed(5)}&radiusKm=10&sort=distance`),
              () => { setLocating(false); toast.error(t('directory.locationDenied')); },
              { timeout: 10_000 },
            );
          }}
        >
          {!locating && <LocateFixed aria-hidden />}
          {t('home.nearMe')}
        </Button>
        <Button type="submit" size="lg">{t('common.search')}</Button>
      </div>
    </form>
  );
}
