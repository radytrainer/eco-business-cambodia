import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { buttonVariants } from '@/components/ui/button';

export default async function NotFound() {
  const t = await getTranslations('common');
  return (
    <div className="container-page py-24 text-center">
      <p className="text-sm font-medium text-brand-700">404</p>
      <h1 className="mt-2 text-3xl">{t('notFound')}</h1>
      <p className="mt-3 text-ink-muted">{t('notFoundText')}</p>
      <Link href="/" className={`${buttonVariants()} mt-8 no-underline`}>{t('goHome')}</Link>
    </div>
  );
}
