import { CheckCircle2, Info, Leaf, ShieldCheck } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { ECO_ACTION_GROUPS, type EcoActionDto } from '@eco/shared-types';
import { ECO_GROUP_COLOR, ECO_GROUP_ICON, groupEcoActions } from './eco-action-groups';
import { cn, localized } from '@/lib/utils';

const PREVIEW = 5; // actions shown per area before "Show N more"

/**
 * "Eco-actions" on a business profile, built to be understood at a glance:
 * 1. a summary panel: how many practices, how many of the 9 areas, and every area lit or dimmed;
 * 2. one card per area with a plain-language explanation and the checked actions.
 * No client JavaScript: the area tiles are anchor links, long lists fold with <details>.
 */
export async function EcoActionsSection({ actions, locale, verified }: { actions: EcoActionDto[]; locale: string; verified: boolean }) {
  const t = await getTranslations('ecoActions');
  const groups = groupEcoActions(actions);
  const counts = new Map(groups.map(([g, list]) => [g, list.length]));

  return (
    <section id="eco-actions" aria-labelledby="eco-actions-title" className="scroll-mt-36">
      <div className="relative overflow-hidden rounded-2xl bg-brand-900 p-6 text-white sm:p-8">
        <Leaf className="pointer-events-none absolute -top-6 -right-6 size-48 text-white/5" aria-hidden />
        <h2 id="eco-actions-title" className="text-sm font-semibold tracking-wider text-white/80 uppercase">{t('title')}</h2>
        {actions.length === 0 ? <p className="mt-3 text-white/90">{t('none')}</p> : (
          <>
            <div className="mt-3 flex flex-wrap items-end gap-x-10 gap-y-3">
              <p><span className="block text-5xl leading-none font-extrabold tabular-nums">{actions.length}</span><span className="mt-1 block text-sm text-white/80">{t('practices')}</span></p>
              <p><span className="block text-3xl leading-none font-extrabold tabular-nums">{counts.size}<span className="text-base font-semibold text-white/70"> / {ECO_ACTION_GROUPS.length}</span></span><span className="mt-1 block text-sm text-white/80">{t('areasCovered')}</span></p>
            </div>
            <ul className="mt-7 grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-5 lg:grid-cols-9">
              {ECO_ACTION_GROUPS.map((g) => {
                const Icon = ECO_GROUP_ICON[g];
                const n = counts.get(g) ?? 0;
                const tile = (
                  <>
                    <span className={cn('relative grid size-12 place-items-center rounded-2xl', n ? 'bg-white' : 'border-[1.5px] border-dashed border-white/30')}>
                      <Icon className="size-6" style={{ color: n ? ECO_GROUP_COLOR[g] : 'rgba(255,255,255,0.45)' }} aria-hidden />
                      {n > 0 && <span className="absolute -top-2 -right-2.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-brand-900 bg-amber-500 px-1 text-[11px] font-bold">{n}</span>}
                    </span>
                    <span className={cn('text-center text-xs leading-tight font-medium', !n && 'text-white/50')}>{t(`group.${g}`)}</span>
                  </>
                );
                return (
                  <li key={g}>
                    {n ? (
                      <a href={`#eco-${g}`} className="flex flex-col items-center gap-2 rounded-lg p-1 text-white no-underline outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-white" aria-label={`${t(`group.${g}`)}: ${n}`}>{tile}</a>
                    ) : (
                      <div className="flex flex-col items-center gap-2 p-1" aria-label={`${t(`group.${g}`)}: ${t('notListed')}`}>{tile}</div>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-6 text-center text-xs text-white/70">{t('jumpHint')}</p>
          </>
        )}
      </div>

      {groups.length > 0 && (
        <>
          <h3 className="mt-8 mb-4 text-xl">{t('whatTheyDo')}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            {groups.map(([g, list]) => {
              const Icon = ECO_GROUP_ICON[g];
              const color = ECO_GROUP_COLOR[g];
              const item = (a: EcoActionDto) => (
                <li key={a.id} className="flex items-start gap-2.5 text-sm leading-5 text-ink">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" style={{ color }} aria-hidden />
                  <span>{localized(a, locale)}</span>
                </li>
              );
              return (
                <article key={g} id={`eco-${g}`} className="scroll-mt-36 overflow-hidden rounded-xl border border-line bg-white shadow-card target:ring-2 target:ring-brand-500">
                  <header className="flex items-start gap-3 border-b border-line p-4" style={{ background: `${color}0d` }}>
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl" style={{ background: `${color}1f`, color }} aria-hidden><Icon className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-base font-semibold text-ink">{t(`group.${g}`)}</h4>
                      <p className="text-xs leading-snug text-ink-muted">{t(`groupDesc.${g}`)}</p>
                    </div>
                    <span className="rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums" style={{ background: `${color}1f`, color }}>{list.length}</span>
                  </header>
                  <div className="p-4">
                  <ul className="space-y-2">{list.slice(0, PREVIEW).map(item)}</ul>
                  {list.length > PREVIEW && (
                    <details className="group mt-2">
                      <summary className="cursor-pointer list-none text-sm font-semibold group-open:hidden" style={{ color }}>{t('showMore', { count: list.length - PREVIEW })}</summary>
                      <ul className="space-y-2">{list.slice(PREVIEW).map(item)}</ul>
                    </details>
                  )}
                  </div>
                </article>
              );
            })}
          </div>
          <p className="mt-4 flex items-center gap-2 text-xs text-ink-muted">
            {verified ? <ShieldCheck className="size-4 text-brand-600" aria-hidden /> : <Info className="size-4" aria-hidden />}
            {verified ? t('noteVerified') : t('noteReported')}
          </p>
        </>
      )}
    </section>
  );
}
