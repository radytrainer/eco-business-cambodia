import { getLocale, getTranslations } from 'next-intl/server';
import type { PublicSettingsDto } from '@eco/shared-types';
import { Link } from '@/i18n/navigation';
import { FacebookIcon, InstagramIcon, TelegramIcon, YouTubeIcon } from '@/components/ui/brand-icons';
import { InstallLink } from '@/components/pwa/install';
import { PartnerLogos } from './partner-logos';

/**
 * Footer with configurable copyright and the organisations behind the platform (Decision D3):
 * the original owner's logo always renders first, then partners, each with its role; managed in Admin → Attribution.
 */
export async function Footer({ settings }: { settings: PublicSettingsDto | null }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const year = new Date().getFullYear();
  const s = settings;
  const link = 'text-sm text-ink-muted no-underline hover:text-brand-700 hover:underline';
  return (
    <footer className="mt-20 border-t border-line bg-sand-50">
      <div className="container-page grid gap-10 py-12 md:grid-cols-4">
        <div className="md:col-span-1">
          <p className="font-semibold">{t('meta.siteName')}</p>
          <p className="mt-2 text-sm text-ink-muted">{t('meta.tagline')}</p>
          {s?.contactEmail && <a className={`${link} mt-3 block`} href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>}
          <InstallLink className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-sand-100" />
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold">{t('footer.explore')}</p>
          <ul className="space-y-2">
            <li><Link className={link} href="/directory">{t('nav.directory')}</Link></li>
            <li><Link className={link} href="/map">{t('nav.map')}</Link></li>
            <li><Link className={link} href="/calculators">{t('nav.calculators')}</Link></li>
            <li><Link className={link} href="/learn">{t('nav.environmentalInfo')}</Link></li>
            <li><Link className={link} href="/events">{t('nav.events')}</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold">{t('footer.forBusinesses')}</p>
          <ul className="space-y-2">
            <li><Link className={link} href="/dashboard/businesses/new">{t('nav.addBusiness')}</Link></li>
            <li><Link className={link} href="/dashboard">{t('nav.dashboard')}</Link></li>
            <li><Link className={link} href="/about">{t('nav.about')}</Link></li>
            <li><Link className={link} href="/contact">{t('nav.contact')}</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold">{t('footer.followUs')}</p>
          <ul className="space-y-2">
            {(
              [
                ['facebook', 'Facebook', FacebookIcon],
                ['instagram', 'Instagram', InstagramIcon],
                ['youtube', 'YouTube', YouTubeIcon],
                ['telegram', 'Telegram', TelegramIcon],
              ] as const
            ).map(([key, name, Icon]) =>
              s?.social[key] ? (
                <li key={key}>
                  <a className={`${link} inline-flex items-center gap-2.5`} href={s.social[key]!} rel="noopener noreferrer" target="_blank">
                    <span className="grid size-8 place-items-center rounded-full border border-line bg-white"><Icon className="size-4" /></span>
                    {name}
                  </a>
                </li>
              ) : null,
            )}
          </ul>
        </div>
      </div>
      {s && (s.attributionLogos.length > 0 || s.partners.length > 0 || (s.supporters ?? []).length > 0) && (
        <section className="border-t border-line" aria-labelledby="footer-partners">
          <div className="container-page py-10 md:py-12">
            <h2 id="footer-partners" className="mb-5 text-center text-base">{t('footer.behindPlatform')}</h2>
            <PartnerLogos attribution={s.attributionLogos} partners={s.partners} locale={locale} />
            {(s.supporters ?? []).length > 0 && (
              <>
                <h2 className="mt-10 mb-5 text-center text-base">{t('footer.supportedBy')}</h2>
                <PartnerLogos attribution={[]} partners={s.supporters} locale={locale} />
              </>
            )}
          </div>
        </section>
      )}
      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-6 md:flex-row md:items-center md:justify-between">
          <p className="text-xs text-ink-muted">{s?.copyrightText ?? `© ${year} Eco-business. All rights reserved.`}</p>
          <div className="text-xs text-ink-muted md:text-right">
            {s?.attributionNote && <p>{s.attributionNote}</p>}
            <p className="mt-1">{t('footer.mapData')}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
