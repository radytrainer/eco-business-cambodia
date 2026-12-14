'use client';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('common');
  return (
    <div className="container-page py-24 text-center">
      <h1 className="text-2xl">{t('error')}</h1>
      <Button className="mt-6" onClick={reset}>{t('retry')}</Button>
    </div>
  );
}
