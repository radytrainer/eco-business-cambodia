import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, CalendarPlus, Mail, MessagesSquare, PencilLine, Store } from 'lucide-react';
import { CONTACT_TOPICS, type ContactTopic } from '@eco/validation';
import { Link } from '@/i18n/navigation';
import { serverApi, safe } from '@/lib/api-server';
import { ContactForm } from '@/components/forms/contact-form';
import { FacebookIcon, InstagramIcon, TelegramIcon, YouTubeIcon } from '@/components/ui/brand-icons';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'contact' });
  return { title: t('title'), description: t('intro'), alternates: { canonical: `/${locale}/contact`, languages: { en: '/en/contact', km: '/km/contact' } } };
}

export default async function ContactPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ topic?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('contact');
  const tn = await getTranslations('nav');
  const asked = (await searchParams).topic;
  const topic: ContactTopic = (CONTACT_TOPICS as readonly string[]).includes(asked ?? '') ? (asked as ContactTopic) : 'general';
  const s = await safe(serverApi.settings.public(), null);

  const socials = ([
    ['facebook', 'Facebook', FacebookIcon],
    ['instagram', 'Instagram', InstagramIcon],
    ['youtube', 'YouTube', YouTubeIcon],
    ['telegram', 'Telegram', TelegramIcon],
  ] as const).filter(([k]) => s?.social?.[k]);

  // Common requests that have a faster route than a message.
  const shortcuts = [
    { icon: Store, title: tn('addBusiness'), text: t('quickAddText'), href: '/dashboard/businesses/new' },
    { icon: PencilLine, title: t('quickFix'), text: t('quickFixText'), href: '/directory' },
    { icon: CalendarPlus, title: t('quickEvent'), text: t('quickEventText'), href: '/contact?topic=event' },
  ];

  return (
    <div className="pb-16">
      {/* Header band (same style as the other pages) */}
      <section className="relative overflow-hidden bg-brand-900 text-white">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 10% 30%, #3a8c5e 0, transparent 45%), radial-gradient(circle at 90% 60%, #25613e 0, transparent 40%)' }} aria-hidden />
        <MessagesSquare className="pointer-events-none absolute -right-8 -bottom-14 size-72 -rotate-6 text-white/[0.05]" aria-hidden />
        <div className="container-page relative pt-10 pb-24 md:pt-14">
          <p className="text-sm font-semibold tracking-wide text-brand-100 uppercase">{t('eyebrow')}</p>
          <h1 className="mt-1 text-3xl text-white md:text-4xl">{t('title')}</h1>
          <p className="mt-2 max-w-2xl text-brand-100">{t('intro')}</p>
        </div>
      </section>

      <div className="container-page -mt-16 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        {/* The form */}
        <section className="relative rounded-3xl border border-line bg-white p-5 shadow-pop md:p-8" aria-labelledby="form-heading">
          <h2 id="form-heading" className="text-xl font-semibold">{t('formTitle')}</h2>
          <p className="mt-1 mb-6 text-sm text-ink-muted">{t('formHint')}</p>
          <ContactForm key={topic} initialTopic={topic} />
        </section>

        {/* Other ways to reach us */}
        <aside className="relative space-y-4 lg:pt-0">
          {s?.contactEmail && (
            <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <span className="grid size-11 place-items-center rounded-xl bg-brand-100 text-brand-800"><Mail className="size-5" aria-hidden /></span>
              <h2 className="mt-3 font-semibold">{t('emailUs')}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t('emailUsText')}</p>
              <a href={`mailto:${s.contactEmail}`} className="mt-3 inline-flex items-center gap-1.5 font-medium break-all text-brand-700 no-underline hover:underline">{s.contactEmail}</a>
            </div>
          )}

          {socials.length > 0 && (
            <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <h2 className="font-semibold">{t('followUs')}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t('followUsText')}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {socials.map(([k, label, Icon]) => (
                  <li key={k}>
                    <a href={s!.social[k]!} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-3.5 text-sm font-medium text-ink no-underline transition hover:border-brand-300 hover:bg-brand-50">
                      <Icon className="size-4" />{label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-brand-100 bg-brand-50 p-5">
            <h2 className="font-semibold">{t('quickHelp')}</h2>
            <p className="mt-1 text-sm text-ink-muted">{t('quickHelpText')}</p>
            <ul className="mt-3 space-y-2">
              {shortcuts.map(({ icon: Icon, title, text, href }) => (
                <li key={title}>
                  <Link href={href} scroll={href.startsWith('/contact') ? false : undefined} className="group flex items-start gap-3 rounded-xl bg-white p-3 text-ink no-underline ring-1 ring-brand-100 transition hover:ring-brand-300">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-800"><Icon className="size-4" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{title}</span>
                      <span className="block text-xs text-ink-muted">{text}</span>
                    </span>
                    <ArrowRight className="mt-2.5 size-4 shrink-0 text-brand-700 transition group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
