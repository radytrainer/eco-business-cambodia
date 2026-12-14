'use client';
import * as DM from '@radix-ui/react-dropdown-menu';
import { ChevronDown, LayoutGrid, Leaf, LogOut, Menu, Plus, Settings, Store, User, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import * as React from 'react';
import { PERMISSIONS } from '@eco/shared-types';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useAuth } from '@/components/providers';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CATEGORY_GROUP_ICON, CATEGORY_GROUP_TINT, GROUP_LINKS } from '@/components/business/category-groups';
import { LEARN_SECTIONS } from '@/components/site/learn-sections';

const NAV = [
  ['/map', 'map'],
  ['/calculators', 'calculators'],
  ['/events', 'events'],
  ['/about', 'about'],
] as const;

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('nav');
  return (
    <div className={cn('inline-flex rounded-md border border-line p-0.5 text-xs', className)} role="group" aria-label={t('language')}>
      {(['en', 'km'] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={locale === l}
          onClick={() => router.replace(pathname + window.location.search, { locale: l })}
          className={cn('rounded px-2 py-1 font-medium', locale === l ? 'bg-brand-600 text-white' : 'text-ink-muted hover:text-ink')}
        >
          {l === 'en' ? 'EN' : 'ខ្មែរ'}
        </button>
      ))}
    </div>
  );
}

/** "Eco-Biz Directory" menu: the three business groups plus "All businesses". */
function DirectoryMenu({ active }: { active: boolean }) {
  const t = useTranslations('nav');
  const tg = useTranslations('groups');
  const router = useRouter();
  const item = 'flex cursor-pointer items-start gap-3 rounded-md px-3 py-2.5 outline-none data-[highlighted]:bg-sand-100';
  return (
    <DM.Root modal={false}>
      <DM.Trigger className={cn('group inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm text-ink-muted outline-none hover:bg-sand-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-500 data-[state=open]:bg-sand-100 data-[state=open]:text-ink', active && 'bg-brand-50 font-medium text-brand-800')}>
        {t('ecoBizDirectory')}<ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="start" sideOffset={8} className="z-[1100] w-80 rounded-lg border border-line bg-white p-1.5 shadow-pop">
          {GROUP_LINKS.map(({ group, href }) => {
            const Icon = CATEGORY_GROUP_ICON[group];
            return (
              <DM.Item key={group} className={item} onSelect={() => router.push(href)}>
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-md', CATEGORY_GROUP_TINT[group])}><Icon className="size-5" aria-hidden /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{tg(group)}</span>
                  <span className="block text-xs leading-snug text-ink-muted">{tg(`${group}_desc`)}</span>
                </span>
              </DM.Item>
            );
          })}
          <DM.Separator className="my-1 h-px bg-line" />
          <DM.Item className={cn(item, 'items-center py-2 text-sm text-brand-700')} onSelect={() => router.push('/directory')}>
            <LayoutGrid className="size-4" aria-hidden />{tg('all')}
          </DM.Item>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

/** "Environmental Info" menu: articles, videos, infographics, DIY projects and eco-organisations. */
function EnvInfoMenu({ active }: { active: boolean }) {
  const t = useTranslations('nav');
  const tl = useTranslations('learn');
  const router = useRouter();
  const item = 'flex cursor-pointer items-start gap-3 rounded-md px-3 py-2.5 outline-none data-[highlighted]:bg-sand-100';
  return (
    <DM.Root modal={false}>
      <DM.Trigger className={cn('group inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm text-ink-muted outline-none hover:bg-sand-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-500 data-[state=open]:bg-sand-100 data-[state=open]:text-ink', active && 'bg-brand-50 font-medium text-brand-800')}>
        {t('environmentalInfo')}<ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="start" sideOffset={8} className="z-[1100] w-80 rounded-lg border border-line bg-white p-1.5 shadow-pop">
          {LEARN_SECTIONS.map(({ type, icon: Icon, tint }) => (
            <DM.Item key={type} className={item} onSelect={() => router.push(`/learn?type=${type}`)}>
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-md', tint)}><Icon className="size-5" aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{tl(`plural.${type}`)}</span>
                <span className="block text-xs leading-snug text-ink-muted">{tl(`menu.${type}`)}</span>
              </span>
            </DM.Item>
          ))}
          <DM.Separator className="my-1 h-px bg-line" />
          <DM.Item className={cn(item, 'items-center py-2 text-sm text-brand-700')} onSelect={() => router.push('/learn')}>
            <LayoutGrid className="size-4" aria-hidden />{tl('allContent')}
          </DM.Item>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

function UserMenu() {
  const { user, logout, can } = useAuth();
  const t = useTranslations('nav');
  const router = useRouter();
  if (!user) return null;
  const item = 'flex cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-sm outline-none data-[highlighted]:bg-sand-100';
  return (
    <DM.Root>
      <DM.Trigger className="inline-flex size-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800" aria-label={t('account')}>
        {user.name.slice(0, 1).toUpperCase()}
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={8} className="z-[1100] min-w-52 rounded-md border border-line bg-white p-1 shadow-pop">
          <div className="px-3 py-2 text-xs text-ink-muted">{user.email}</div>
          <DM.Item className={item} onSelect={() => router.push('/account')}><User className="size-4" />{t('account')}</DM.Item>
          <DM.Item className={item} onSelect={() => router.push('/dashboard')}><Store className="size-4" />{t('dashboard')}</DM.Item>
          {can(PERMISSIONS.BUSINESS_REVIEW) && <DM.Item className={item} onSelect={() => router.push('/admin')}><Settings className="size-4" />{t('admin')}</DM.Item>}
          <DM.Separator className="my-1 h-px bg-line" />
          <DM.Item className={item} onSelect={async () => { await logout(); router.push('/'); }}><LogOut className="size-4" />{t('logout')}</DM.Item>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

export function Header() {
  const t = useTranslations('nav');
  const tg = useTranslations('groups');
  const tl = useTranslations('learn');
  const { user, ready } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-[900] border-b border-line bg-white/95 backdrop-blur">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">{t('skip')}</a>
      <div className="container-page flex h-16 items-center gap-6">
        <Link href="/" className="flex items-center gap-2 font-semibold text-ink no-underline">
          <span className="grid size-8 place-items-center rounded-md bg-brand-600 text-white"><Leaf className="size-5" aria-hidden /></span>
          <span className="leading-tight">Eco Business<span className="block text-xs font-normal text-ink-muted">Cambodia</span></span>
        </Link>
        <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label="Main">
          <DirectoryMenu active={pathname.startsWith('/directory') || pathname.startsWith('/categories')} />
          <EnvInfoMenu active={pathname.startsWith('/learn')} />
          {NAV.map(([href, key]) => (
            <Link key={href} href={href} aria-current={pathname.startsWith(href) ? 'page' : undefined}
              className={cn('rounded-md px-3 py-2 text-sm text-ink-muted no-underline hover:bg-sand-100 hover:text-ink', pathname.startsWith(href) && 'bg-brand-50 font-medium text-brand-800')}>
              {t(key)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LanguageSwitcher className="hidden sm:inline-flex" />
          <Link href="/dashboard/businesses/new" aria-current={pathname.startsWith('/dashboard/businesses/new') ? 'page' : undefined}
            className="group hidden h-9 items-center gap-2 rounded-full bg-gradient-to-r from-brand-600 to-brand-700 py-1 pr-4 pl-1 text-sm font-semibold text-white no-underline shadow-sm ring-1 ring-brand-700/20 transition hover:from-brand-700 hover:to-brand-800 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 md:inline-flex">
            <span className="grid size-7 place-items-center rounded-full bg-white/20 transition group-hover:rotate-90"><Plus className="size-4" aria-hidden /></span>
            {t('addBusiness')}
          </Link>
          {ready && (user ? <UserMenu /> : <Link href="/login" className={cn(buttonVariants({ size: 'sm' }), 'no-underline')}>{t('login')}</Link>)}
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav" aria-label={t('menu')}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" className="border-t border-line bg-white lg:hidden" aria-label="Mobile">
          <div className="container-page flex flex-col py-2">
            <p className="px-2 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('ecoBizDirectory')}</p>
            <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GROUP_LINKS.map(({ group, href }) => {
                const Icon = CATEGORY_GROUP_ICON[group];
                return (
                  <Link key={group} href={href} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md border border-line px-2.5 py-2 text-sm text-ink no-underline hover:bg-sand-100">
                    <span className={cn('grid size-7 shrink-0 place-items-center rounded', CATEGORY_GROUP_TINT[group])}><Icon className="size-4" aria-hidden /></span>{tg(group)}
                  </Link>
                );
              })}
              <Link href="/directory" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md border border-line px-2.5 py-2 text-sm text-brand-700 no-underline hover:bg-sand-100">
                <span className="grid size-7 shrink-0 place-items-center rounded bg-sand-100"><LayoutGrid className="size-4" aria-hidden /></span>{tg('all')}
              </Link>
            </div>
            <p className="px-2 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('environmentalInfo')}</p>
            <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {LEARN_SECTIONS.map(({ type, icon: Icon, tint }) => (
                <Link key={type} href={`/learn?type=${type}`} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md border border-line px-2.5 py-2 text-sm text-ink no-underline hover:bg-sand-100">
                  <span className={cn('grid size-7 shrink-0 place-items-center rounded', tint)}><Icon className="size-4" aria-hidden /></span>{tl(`plural.${type}`)}
                </Link>
              ))}
            </div>
            {NAV.map(([href, key]) => (
              <Link key={href} href={href} className="rounded-md px-2 py-3 text-ink no-underline hover:bg-sand-100">{t(key)}</Link>
            ))}
            <Link href="/dashboard/businesses/new" onClick={() => setOpen(false)} className="my-2 flex items-center gap-3 rounded-xl bg-brand-600 px-3 py-3 font-semibold text-white no-underline hover:bg-brand-700">
              <span className="grid size-8 place-items-center rounded-full bg-white/20"><Plus className="size-4" aria-hidden /></span>{t('addBusiness')}
            </Link>
            <LanguageSwitcher className="my-2 self-start" />
          </div>
        </nav>
      )}
    </header>
  );
}
