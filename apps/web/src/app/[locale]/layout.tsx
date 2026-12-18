import type { Metadata, Viewport } from 'next';
import { Inter, Noto_Sans_Khmer } from 'next/font/google';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { Providers } from '@/components/providers';
import { Header } from '@/components/site/header';
import { Footer } from '@/components/site/footer';
import { InstallCard } from '@/components/pwa/install';
import { ServiceWorker } from '@/components/pwa/service-worker';
import { GoogleAnalytics } from '@/components/analytics/google-analytics';
import { serverApi, safe } from '@/lib/api-server';
import { SITE_URL } from '@/lib/utils';
import '../globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const khmer = Noto_Sans_Khmer({ subsets: ['khmer'], variable: '--font-khmer', display: 'swap', weight: ['400', '500', '600', '700'] });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// Pages are refreshed at most every 60 s, so a page built while the API was unreachable heals itself.
export const revalidate = 60;

export const viewport: Viewport = { themeColor: '#2f7d4f', width: 'device-width', initialScale: 1 };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${t('siteName')} — ${t('tagline')}`, template: `%s | ${t('siteName')}` },
    description: t('description'),
    alternates: { canonical: `/${locale}`, languages: { en: '/en', km: '/km', 'x-default': '/en' } },
    openGraph: { type: 'website', siteName: t('siteName'), locale: locale === 'km' ? 'km_KH' : 'en_US'},
    twitter: { card: 'summary_large_image' },
    icons: { icon: '/favicon.svg', apple: '/icons/apple-touch-icon.png' },
    appleWebApp: { capable: true, title: 'Eco Business', statusBarStyle: 'default' },
  };
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [settings, t] = await Promise.all([safe(serverApi.settings.public(), null), getTranslations('common')]);
  // Off unless explicitly enabled (e.g. on a staging site that still has seeded demo listings).
  const showDemo = process.env.NEXT_PUBLIC_SHOW_DEMO_NOTICE === 'true';

  return (
    <html lang={locale} className={`${inter.variable} ${khmer.variable}`}>
      <body className="flex min-h-screen flex-col">
        <NextIntlClientProvider>
          <Providers>
            {showDemo && <div className="bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900">{t('demoNotice')}</div>}
            <ServiceWorker />
            <Header />
            <main id="main" className="flex-1">{children}</main>
            <Footer settings={settings} />
            <InstallCard />
          </Providers>
          <GoogleAnalytics />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
