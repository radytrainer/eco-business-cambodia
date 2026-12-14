import { BadgeCheck, Clock, Globe, Mail, MapPin, Phone, Recycle, Tag } from 'lucide-react';
import { FacebookIcon, TelegramIcon } from '@/components/ui/brand-icons';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ApiError } from '@eco/api-client';
import type { BusinessDetailDto } from '@eco/shared-types';
import { serverApi } from '@/lib/api-server';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { CategoryIcon } from '@/components/business/category-icon';
import { EcoActionsSection } from '@/components/business/eco-actions';
import { ContactLink, DirectionsMenu, FavoriteButton, SecondaryActions, ShareButton, TrackView } from '@/components/business/business-actions';
import { EcoMap } from '@/components/map';
import { cn, DAY_KEYS, formatDate, isOpenNow, localized, SITE_URL } from '@/lib/utils';

type Params = Promise<{ locale: string; slug: string }>;

async function load(slug: string, locale: string): Promise<BusinessDetailDto | null> {
  try {
    return await serverApi.businesses.bySlug(slug, locale);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const b = await load(slug, locale);
  if (!b) return {};
  const desc = b.shortDescription ?? `${localized(b.primaryCategory, locale)} — ${localized(b.province, locale)}`;
  return {
    title: b.name,
    description: desc,
    alternates: { canonical: `/${locale}/business/${slug}`, languages: { en: `/en/business/${slug}`, km: `/km/business/${slug}` } },
    openGraph: { title: b.name, description: desc, type: 'website', images: b.coverUrl ? [b.coverUrl] : undefined },
  };
}

export default async function BusinessPage({ params }: { params: Params }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const b = await load(slug, locale);
  if (!b) notFound();
  const t = await getTranslations();
  const open = isOpenNow(b.openingHours);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `${SITE_URL}/${locale}/business/${b.slug}`,
    name: b.name,
    description: b.description ?? undefined,
    url: `${SITE_URL}/${locale}/business/${b.slug}`,
    telephone: b.phone ?? undefined,
    email: b.email ?? undefined,
    image: b.coverUrl ?? b.logoUrl ?? undefined,
    sameAs: [b.website, b.facebook].filter(Boolean),
    address: { '@type': 'PostalAddress', streetAddress: b.address ?? undefined, addressLocality: b.district?.nameEn, addressRegion: b.province?.nameEn, addressCountry: 'KH' },
    geo: { '@type': 'GeoCoordinates', latitude: b.latitude, longitude: b.longitude },
    openingHoursSpecification: b.openingHours.filter((h) => !h.isClosed).map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][h.dayOfWeek]}`, opens: h.opensAt, closes: h.closesAt })),
  };

  const contactRow = 'flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm text-ink no-underline hover:bg-sand-50';
  const telegramHref = b.telegram ? `https://t.me/${b.telegram.replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '')}` : null;
  const today = new Date(Date.now() + 7 * 3_600_000).getUTCDay(); // Cambodia (UTC+7)
  const place = [b.district && localized(b.district, locale), b.province && localized(b.province, locale)].filter(Boolean).join(', ');
  const cat = b.primaryCategory;
  const sections = [
    { id: 'eco-actions', label: t('business.ecoTab'), show: true },
    { id: 'about', label: t('business.about'), show: !!b.description || b.services.length > 0 || b.materials.length > 0 },
    { id: 'photos', label: t('business.photos'), show: b.images.length > 0 },
    { id: 'location', label: t('business.location'), show: true },
  ].filter((x) => x.show);
  const hoursText = (d: number) => {
    const rows = b.openingHours.filter((h) => h.dayOfWeek === d && !h.isClosed && h.opensAt && h.closesAt);
    if (!rows.length) return null;
    return rows.map((h) => (h.opensAt === '00:00' && (h.closesAt === '24:00' || h.closesAt === '23:59') ? t('business.open24') : `${h.opensAt}–${h.closesAt}`)).join(', ');
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <TrackView id={b.id} />
      {/* Cover photo, or the category colour with its icon as a watermark. */}
      <div className="relative h-56 overflow-hidden md:h-80" style={{ background: b.coverUrl ? `center/cover url(${JSON.stringify(b.coverUrl)})` : `linear-gradient(135deg, ${cat.color}, ${cat.color}bb)` }}>
        {!b.coverUrl && <CategoryIcon icon={cat.icon} className="absolute -right-6 -bottom-10 size-72 text-white/10" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
      </div>

      <div className="container-page pb-12">
        {/* Identity card overlapping the cover. */}
        <div className="relative -mt-20 rounded-2xl border border-line bg-white p-5 shadow-pop md:-mt-24 md:p-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div className="flex min-w-0 items-start gap-4 md:gap-5">
              <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-white md:size-24">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {b.logoUrl ? <img src={b.logoUrl} alt="" className="h-full w-full object-contain p-1.5" /> : <span style={{ color: cat.color }}><CategoryIcon icon={cat.icon} className="size-10" /></span>}
              </div>
              <div className="min-w-0">
                <nav aria-label="Breadcrumb" className="text-sm text-ink-muted">
                  <Link href="/directory" className="text-ink-muted">{t('nav.directory')}</Link> /{' '}
                  <Link href={`/categories/${cat.slug}`} className="text-ink-muted">{localized(cat, locale)}</Link>
                </nav>
                <h1 className="mt-1 text-2xl leading-tight md:text-3xl">{b.name}</h1>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Link href={`/categories/${cat.slug}`} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold no-underline" style={{ background: `${cat.color}1f`, color: cat.color }}>
                    <CategoryIcon icon={cat.icon} className="size-3.5" />{localized(cat, locale)}
                  </Link>
                  {b.isVerified ? <Badge tone="success" title={t('business.verifiedHelp')}><BadgeCheck aria-hidden />{t('business.verified')}</Badge> : <Badge>{t('business.unverified')}</Badge>}
                  {open !== null && <Badge tone={open ? 'success' : 'neutral'}><Clock aria-hidden />{open ? t('business.openNow') : t('business.closedNow')}</Badge>}
                  {b.categories.filter((c) => c.id !== cat.id).map((c) => <Badge key={c.id} tone="brand">{localized(c, locale)}</Badge>)}
                </div>
                {place && <p className="mt-2.5 flex items-center gap-1.5 text-sm text-ink-muted"><MapPin className="size-4 shrink-0" aria-hidden />{place}</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 md:justify-end">
              <DirectionsMenu id={b.id} lat={b.latitude} lng={b.longitude} />
              <FavoriteButton id={b.id} />
              <ShareButton title={b.name} />
            </div>
          </div>
        </div>

        {/* In-page links, kept under the site header while scrolling. */}
        <nav aria-label={t('business.onThisPage')} className="sticky top-16 z-20 -mx-4 mt-6 border-b border-line bg-sand-50/95 px-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-2">
          <ul className="flex gap-1 overflow-x-auto py-2 text-sm">
            {sections.map((x) => (
              <li key={x.id}><a href={`#${x.id}`} className="block rounded-lg px-3 py-1.5 font-medium whitespace-nowrap text-ink-muted no-underline hover:bg-white hover:text-ink">
                {x.label}{x.id === 'eco-actions' && b.ecoActions.length > 0 && <span className="ml-1.5 rounded-full bg-brand-600 px-1.5 py-0.5 text-[11px] font-bold text-white">{b.ecoActions.length}</span>}
              </a></li>
            ))}
          </ul>
        </nav>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-12">
            <EcoActionsSection actions={b.ecoActions ?? []} locale={locale} verified={b.isVerified} />

            {(b.description || b.services.length > 0 || b.materials.length > 0) && (
              <section id="about" className="scroll-mt-32 space-y-8">
                {b.description && (
                  <div>
                    <h2 className="mb-3 text-xl">{t('business.about')}</h2>
                    <p className="max-w-prose leading-7 whitespace-pre-line text-ink">{b.description}</p>
                  </div>
                )}
                {b.services.length > 0 && (
                  <div>
                    <h2 className="mb-3 text-xl">{t('business.services')}</h2>
                    <ul className="flex flex-wrap gap-2">{b.services.map((s) => <li key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-sm"><Tag className="size-3.5 text-brand-600" aria-hidden />{localized(s, locale)}</li>)}</ul>
                  </div>
                )}
                {b.materials.length > 0 && (
                  <div>
                    <h2 className="mb-3 text-xl">{t('business.materials')}</h2>
                    <ul className="flex flex-wrap gap-2">{b.materials.map((m) => <li key={m.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-sm"><Recycle className="size-3.5 text-brand-600" aria-hidden />{localized(m, locale)}</li>)}</ul>
                  </div>
                )}
              </section>
            )}

            {b.images.length > 0 && (
              <section id="photos" className="scroll-mt-32">
                <h2 className="mb-3 text-xl">{t('business.photos')}</h2>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {b.images.map((i) => (
                    <li key={i.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={i.url} alt={i.altText ?? i.caption ?? b.name} className="aspect-[4/3] w-full rounded-xl object-cover" loading="lazy" />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section id="location" className="scroll-mt-32">
              <h2 className="mb-3 text-xl">{t('business.location')}</h2>
              {b.address && <p className="mb-3 flex items-start gap-2 text-sm text-ink-muted"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />{b.address}</p>}
              <EcoMap locale={locale} center={[b.latitude, b.longitude]} zoom={15} className="h-72 w-full rounded-xl border border-line" scrollWheelZoom={false} showLocate={false}
                staticMarkers={[{ id: b.id, slug: b.slug, name: b.name, latitude: b.latitude, longitude: b.longitude, categorySlug: cat.slug, color: cat.color, icon: cat.icon, isVerified: b.isVerified }]} />
            </section>
          </div>

          <aside className="space-y-5 lg:sticky lg:top-36 lg:self-start">
            <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <h2 className="mb-2 text-base">{t('business.contact')}</h2>
              {b.address && <a href={`https://www.google.com/maps/dir/?api=1&destination=${b.latitude},${b.longitude}`} target="_blank" rel="noopener" className={contactRow}><MapPin className="size-4 shrink-0 text-brand-700" aria-hidden /><span className="line-clamp-2">{b.address}</span></a>}
              {b.phone && <ContactLink id={b.id} href={`tel:${b.phone.replace(/\s/g, '')}`} className={contactRow}><Phone className="size-4 text-brand-700" aria-hidden />{b.phone}</ContactLink>}
              {b.email && <ContactLink id={b.id} href={`mailto:${b.email}`} className={contactRow}><Mail className="size-4 text-brand-700" aria-hidden /><span className="truncate">{b.email}</span></ContactLink>}
              {b.website && <ContactLink id={b.id} href={b.website} className={contactRow}><Globe className="size-4 text-brand-700" aria-hidden /><span className="truncate">{b.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</span></ContactLink>}
              {b.facebook && <ContactLink id={b.id} href={b.facebook} className={contactRow}><FacebookIcon className="size-4" />{t('business.facebook')}</ContactLink>}
              {telegramHref && <ContactLink id={b.id} href={telegramHref} className={contactRow}><TelegramIcon className="size-4" />{b.telegram}</ContactLink>}
            </div>
            {b.openingHours.length > 0 && (
              <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-base">{t('business.hours')}</h2>
                  {open !== null && (
                    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold', open ? 'bg-brand-50 text-brand-800' : 'bg-red-50 text-danger')}>
                      <span className={cn('size-2 rounded-full', open ? 'bg-brand-600' : 'bg-danger')} aria-hidden />{open ? t('business.openNow') : t('business.closedNow')}
                    </span>
                  )}
                </div>
                <table className="w-full text-sm">
                  <tbody>
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                      const text = hoursText(d);
                      const isToday = d === today;
                      return (
                        <tr key={d} className={cn(isToday && 'bg-brand-50 font-semibold text-brand-800')}>
                          <th scope="row" className={cn('rounded-l-md py-1.5 pl-2 text-left font-normal', isToday ? 'font-semibold' : 'text-ink-muted')}>
                            {t(`business.days.${DAY_KEYS[d]}`)}{isToday && <span className="ml-1 text-xs">· {t('business.today')}</span>}
                          </th>
                          <td className={cn('rounded-r-md py-1.5 pr-2 text-right tabular-nums', !text && 'text-ink-muted')}>{text ?? t('business.closed')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <SecondaryActions id={b.id} hasOwner={!!b.ownerId} />
            <p className="text-xs text-ink-muted">{t('business.lastUpdated', { date: formatDate(b.updatedAt, locale) })}</p>
            {b.attributionText && <p className="text-xs text-ink-muted">{t('business.attribution')}: {b.attributionText}</p>}
          </aside>
        </div>
      </div>
    </>
  );
}
