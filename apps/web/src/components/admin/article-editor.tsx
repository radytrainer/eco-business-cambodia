'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, CheckCircle2, ExternalLink, ImagePlus, Info, Save, Send, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import { ARTICLE_TYPES, PERMISSION_STATUSES, type ArticleType, type ContentStatus, type PermissionStatus } from '@eco/shared-types';
import { articleUpsertSchema, type ArticleUpsertInput } from '@eco/validation';
import { api } from '@/lib/api-client';
import { Link, useRouter } from '@/i18n/navigation';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton, Spinner } from '@/components/ui/feedback';
import { Input, Label, Select, Textarea } from '@/components/ui/form';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { cn, SITE_URL } from '@/lib/utils';
import { videoEmbed } from '@/lib/video';

type Tr = { locale: 'en' | 'km'; title: string; excerpt: string | null; body: string; seoTitle: string | null; seoDescription: string | null };
interface ArticleFull {
  id: string; slug: string; type: ArticleType; status: ContentStatus; publishedAt: string | null;
  categoryId: string | null; coverMediaId: string | null; cover?: { url: string } | null;
  sourceName: string | null; sourceUrl: string | null; sourceAuthor: string | null; license: string | null; permissionStatus: PermissionStatus;
  mediaUrl: string | null; language: string | null; translations: Tr[];
}
type Errs = Partial<Record<string, string>>;

const TYPE_LABEL: Record<ArticleType, string> = { ARTICLE: 'Article', GUIDE: 'Guide / DIY', NEWS: 'News', STORY: 'Business story', CAMPAIGN: 'Campaign', RESOURCE: 'Resource / organisation', VIDEO: 'Video', INFOGRAPHIC: 'Infographic' };
const RIGHTS_OK: PermissionStatus[] = ['OWNED', 'TRANSFERRED', 'LICENSED'];
const RIGHTS_LABEL: Record<PermissionStatus, string> = { OWNED: 'Owned by us', TRANSFERRED: 'Transferred to us', LICENSED: 'Licensed / permission given', PERMISSION_NEEDED: 'Permission needed', UNKNOWN: 'Unknown' };
const emptyTr = (locale: 'en' | 'km'): Tr => ({ locale, title: '', excerpt: null, body: '', seoTitle: null, seoDescription: null });
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function emptyArticle(): ArticleFull {
  return { id: '', slug: '', type: 'ARTICLE', status: 'DRAFT', publishedAt: null, categoryId: null, coverMediaId: null, cover: null, sourceName: null, sourceUrl: null, sourceAuthor: null, license: null, permissionStatus: 'OWNED', mediaUrl: null, language: null, translations: [emptyTr('en')] };
}

export function ArticleEditorPage({ id }: { id: string | null }) {
  const q = useQuery({ queryKey: ['admin', 'article', id], queryFn: () => api.get<ArticleFull>(`/admin/articles/${id}`), enabled: !!id });
  if (id && q.isLoading) return <Skeleton className="h-[70vh]" />;
  if (id && !q.data) return <p className="text-danger">{(q.error as Error)?.message ?? 'Article not found'}</p>;
  return <ArticleForm initial={q.data ?? emptyArticle()} />;
}

function ArticleForm({ initial }: { initial: ArticleFull }) {
  const router = useRouter();
  const locale = useLocale();
  const qc = useQueryClient();
  const isNew = !initial.id;
  const [a, setA] = React.useState<ArticleFull>(() => ({ ...initial, translations: initial.translations.length ? initial.translations : [emptyTr('en')] }));
  const [lang, setLang] = React.useState<'en' | 'km'>('en');
  const [errors, setErrors] = React.useState<Errs>({});
  const [slugTouched, setSlugTouched] = React.useState(!isNew);
  const [dirty, setDirty] = React.useState(false);
  const categories = useQuery({ queryKey: ['article-categories'], queryFn: () => api.articles.categories(), staleTime: 600_000 });

  // Warn before leaving with unsaved changes.
  React.useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const tr = a.translations.find((t) => t.locale === lang) ?? emptyTr(lang);
  const en = a.translations.find((t) => t.locale === 'en') ?? emptyTr('en');
  const set = <K extends keyof ArticleFull>(k: K, v: ArticleFull[K]) => { setA((x) => ({ ...x, [k]: v })); setDirty(true); setErrors((e) => ({ ...e, [k]: undefined })); };
  const setTr = (patch: Partial<Tr>) => {
    setA((x) => {
      const cur = x.translations.find((t) => t.locale === lang) ?? emptyTr(lang);
      const next = { ...cur, ...patch };
      const slug = lang === 'en' && patch.title !== undefined && !slugTouched ? slugify(patch.title) : x.slug;
      return { ...x, slug, translations: [...x.translations.filter((t) => t.locale !== lang), next] };
    });
    setDirty(true);
    setErrors((e) => ({ ...e, [`${lang}.title`]: undefined }));
  };

  const save = useMutation({
    mutationFn: (body: ArticleUpsertInput) => (isNew ? api.send<{ id: string }>('POST', '/admin/articles', body) : api.send('PATCH', `/admin/articles/${initial.id}`, body)),
    onSuccess: (res, body) => {
      setDirty(false);
      toast.success(body.status === 'PUBLISHED' ? 'Published' : 'Saved');
      qc.invalidateQueries({ queryKey: ['admin', 'articles'] });
      qc.invalidateQueries({ queryKey: ['admin', 'article', initial.id] });
      if (isNew && res && (res as { id?: string }).id) router.replace(`/admin/content/articles/${(res as { id: string }).id}`);
    },
    onError: (e) => setErrors({ form: (e as Error).message }),
  });

  const submit = (status: ContentStatus) => {
    const e: Errs = {};
    if (en.title.trim().length < 3) e['en.title'] = 'Add an English title (at least 3 characters).';
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.slug)) e.slug = 'Use lowercase letters, numbers and dashes.';
    if (a.type === 'VIDEO' && !a.mediaUrl) e.mediaUrl = 'Add the video link.';
    if (a.type === 'INFOGRAPHIC' && !a.coverMediaId) e.cover = 'Upload the infographic image.';
    if (status === 'PUBLISHED' && !RIGHTS_OK.includes(a.permissionStatus)) e.permissionStatus = 'Confirm the rights (Owned, Transferred or Licensed) before publishing.';
    if (Object.keys(e).length) {
      setErrors(e);
      if (e['en.title']) setLang('en');
      toast.error('Please fix the highlighted fields.');
      return;
    }
    const body: ArticleUpsertInput = {
      slug: a.slug, type: a.type, status, publishedAt: a.publishedAt, categoryId: a.categoryId, coverMediaId: a.coverMediaId,
      sourceName: a.sourceName || null, sourceUrl: a.sourceUrl || null, sourceAuthor: a.sourceAuthor || null, license: a.license || null,
      permissionStatus: a.permissionStatus, mediaUrl: a.mediaUrl || null, language: a.language || null,
      translations: a.translations.filter((t) => t.title.trim()).map((t) => ({ ...t, excerpt: t.excerpt || null, seoTitle: t.seoTitle || null, seoDescription: t.seoDescription || null })),
    };
    const p = articleUpsertSchema.safeParse(body);
    if (!p.success) return setErrors({ form: p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n') });
    setErrors({});
    set('status', status);
    save.mutate(body);
  };

  const hasKm = !!a.translations.find((t) => t.locale === 'km' && t.title.trim());
  const embed = a.type === 'VIDEO' ? videoEmbed(a.mediaUrl) : null;
  const seoTitle = tr.seoTitle || tr.title || 'Article title';
  const seoDesc = tr.seoDescription || tr.excerpt || plain(tr.body).slice(0, 160) || 'A short summary appears here in search results.';

  return (
    <div>
      {/* Top bar */}
      <div className="sticky top-16 z-20 -mx-4 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/admin/content" className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line text-ink-muted no-underline hover:bg-sand-100" aria-label="Back to articles"><ArrowLeft className="size-4" /></Link>
          <div className="min-w-0">
            <p className="text-xs text-ink-muted">{isNew ? 'New' : 'Edit'} · {TYPE_LABEL[a.type]}</p>
            <h1 className="truncate text-lg font-semibold">{en.title || 'Untitled'}</h1>
          </div>
          {!isNew && <StatusBadge status={initial.status} />}
          {dirty && <span className="text-xs text-warning">Unsaved changes</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isNew && initial.status === 'PUBLISHED' && (
            <a href={`/${locale}/learn/${initial.slug}`} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-ink-muted no-underline hover:bg-sand-100"><ExternalLink className="size-4" aria-hidden />View</a>
          )}
          <Button type="button" variant="outline" size="sm" loading={save.isPending && a.status !== 'PUBLISHED'} onClick={() => submit('DRAFT')}><Save />{initial.status === 'PUBLISHED' ? 'Unpublish & save' : 'Save draft'}</Button>
          <Button type="button" size="sm" loading={save.isPending && a.status === 'PUBLISHED'} onClick={() => submit('PUBLISHED')}><Send />{initial.status === 'PUBLISHED' ? 'Update' : 'Publish'}</Button>
        </div>
      </div>

      {errors.form && <p className="mb-4 flex items-start gap-2 rounded-lg bg-danger/5 p-3 text-sm whitespace-pre-line text-danger" role="alert"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{errors.form}</p>}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Main column */}
        <div className="min-w-0 space-y-4">
          <div role="tablist" aria-label="Language" className="inline-flex gap-1 rounded-lg bg-sand-100 p-1">
            {(['en', 'km'] as const).map((l) => {
              const filled = !!a.translations.find((t) => t.locale === l && t.title.trim());
              return (
                <button type="button" key={l} role="tab" aria-selected={lang === l} onClick={() => setLang(l)} className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm', lang === l ? 'bg-white font-medium shadow-card' : 'text-ink-muted')}>
                  {l === 'en' ? 'English' : 'ខ្មែរ Khmer'}
                  {filled ? <CheckCircle2 className="size-3.5 text-brand-600" aria-label="has content" /> : l === 'km' && <span className="text-xs text-ink-muted">(optional)</span>}
                </button>
              );
            })}
          </div>
          {lang === 'km' && !hasKm && <p className="flex items-center gap-2 text-sm text-ink-muted"><Info className="size-4" aria-hidden />Without a Khmer version, Khmer readers see the English article with a notice.</p>}

          <div>
            <label htmlFor="art-title" className="sr-only">Title</label>
            <textarea
              id="art-title"
              lang={lang}
              rows={1}
              value={tr.title}
              onChange={(e) => setTr({ title: e.target.value })}
              onInput={(e) => { const el = e.currentTarget; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }}
              placeholder={lang === 'en' ? 'Article title' : 'ចំណងជើងអត្ថបទ'}
              maxLength={200}
              className={cn('w-full resize-none overflow-hidden bg-transparent text-3xl leading-tight font-bold tracking-tight outline-none placeholder:text-ink-muted/40', errors[`${lang}.title`] && 'text-danger')}
            />
            {errors[`${lang}.title`] && <p className="text-sm text-danger" role="alert">{errors[`${lang}.title`]}</p>}
          </div>

          <div>
            <Label htmlFor="art-excerpt">Summary <span className="font-normal text-ink-muted">— shown on cards and under the title</span></Label>
            <Textarea id="art-excerpt" lang={lang} rows={3} value={tr.excerpt ?? ''} onChange={(e) => setTr({ excerpt: e.target.value })} maxLength={500} placeholder="One or two sentences that tell readers what this is about." />
            <p className="mt-1 text-right text-xs text-ink-muted tabular-nums">{(tr.excerpt ?? '').length}/500</p>
          </div>

          {a.type === 'VIDEO' && (
            <div className="rounded-xl border border-line bg-white p-4">
              <Label htmlFor="art-media">Video link <span className="text-danger">*</span></Label>
              <Input id="art-media" type="url" value={a.mediaUrl ?? ''} onChange={(e) => set('mediaUrl', e.target.value)} placeholder="https://www.youtube.com/watch?v=…" className={cn(errors.mediaUrl && 'border-danger')} />
              {errors.mediaUrl ? <p className="mt-1 text-sm text-danger">{errors.mediaUrl}</p> : <p className="mt-1 text-xs text-ink-muted">YouTube, Vimeo or Facebook. It is embedded on the page.</p>}
              {embed && <div className="mt-3 aspect-video overflow-hidden rounded-lg bg-ink"><iframe src={embed.src} title="Video preview" className="h-full w-full" allowFullScreen /></div>}
              {a.mediaUrl && !embed && <p className="mt-2 text-sm text-warning">This link cannot be embedded; visitors will get a “Watch” link instead.</p>}
            </div>
          )}

          <div>
            <Label>Content</Label>
            <RichTextEditor key={lang} lang={lang} value={tr.body} onChange={(html) => setTr({ body: html })} ariaLabel={`Article content (${lang === 'en' ? 'English' : 'Khmer'})`} placeholder={a.type === 'VIDEO' ? 'Describe the video: what it covers and who made it.' : 'Write the article, or paste it from Word or Google Docs…'} />
          </div>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-36 lg:self-start">
          <Panel title="Publishing">
            <div className="space-y-3">
              <div>
                <Label htmlFor="art-type">Type</Label>
                <Select id="art-type" value={a.type} onChange={(e) => set('type', e.target.value as ArticleType)}>
                  {ARTICLE_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="art-cat">Topic</Label>
                <Select id="art-cat" value={a.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value || null)}>
                  <option value="">No topic</option>
                  {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="art-date">Publish date</Label>
                <Input id="art-date" type="date" value={a.publishedAt ? a.publishedAt.slice(0, 10) : ''} onChange={(e) => set('publishedAt', e.target.value ? new Date(`${e.target.value}T09:00:00+07:00`).toISOString() : null)} />
                <p className="mt-1 text-xs text-ink-muted">Empty = today when you publish.</p>
              </div>
              {(a.type === 'VIDEO' || a.type === 'INFOGRAPHIC') && (
                <div>
                  <Label htmlFor="art-lang">Language</Label>
                  <Input id="art-lang" value={a.language ?? ''} onChange={(e) => set('language', e.target.value)} maxLength={80} placeholder="e.g. Khmer, with English subtitles" />
                </div>
              )}
            </div>
          </Panel>

          <Panel title={a.type === 'INFOGRAPHIC' ? 'Infographic image *' : 'Cover image'}>
            <CoverPicker value={a.coverMediaId ? { id: a.coverMediaId, url: a.cover?.url ?? '' } : null} onChange={(m) => { setA((x) => ({ ...x, coverMediaId: m?.id ?? null, cover: m ? { url: m.url } : null })); setDirty(true); setErrors((e) => ({ ...e, cover: undefined })); }} />
            {errors.cover && <p className="mt-2 text-sm text-danger">{errors.cover}</p>}
          </Panel>

          <Panel title="Source & rights">
            <div className="space-y-3">
              <div>
                <Label htmlFor="art-perm">Rights</Label>
                <Select id="art-perm" value={a.permissionStatus} onChange={(e) => set('permissionStatus', e.target.value as PermissionStatus)} className={cn(errors.permissionStatus && 'border-danger')}>
                  {PERMISSION_STATUSES.map((p) => <option key={p} value={p}>{RIGHTS_LABEL[p]}</option>)}
                </Select>
                {errors.permissionStatus ? <p className="mt-1 text-xs text-danger">{errors.permissionStatus}</p> : !RIGHTS_OK.includes(a.permissionStatus) && <p className="mt-1 text-xs text-warning">Cannot be published until the rights are confirmed.</p>}
              </div>
              <div><Label htmlFor="art-src">Source name</Label><Input id="art-src" value={a.sourceName ?? ''} onChange={(e) => set('sourceName', e.target.value)} placeholder="e.g. phnompenhpost.com" /></div>
              <div><Label htmlFor="art-srcu">Source link</Label><Input id="art-srcu" type="url" value={a.sourceUrl ?? ''} onChange={(e) => set('sourceUrl', e.target.value)} placeholder="https://" /></div>
              <div><Label htmlFor="art-auth">Original author</Label><Input id="art-auth" value={a.sourceAuthor ?? ''} onChange={(e) => set('sourceAuthor', e.target.value)} /></div>
              <div><Label htmlFor="art-lic">Licence</Label><Input id="art-lic" value={a.license ?? ''} onChange={(e) => set('license', e.target.value)} placeholder="e.g. CC BY 4.0" /><p className="mt-1 text-xs text-ink-muted">Only public licences (e.g. Creative Commons) are shown to readers.</p></div>
            </div>
          </Panel>

          <Panel title="Search engines">
            <div className="space-y-3">
              <div>
                <Label htmlFor="art-slug">Web address</Label>
                <Input id="art-slug" value={a.slug} onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase()); }} className={cn(errors.slug && 'border-danger')} />
                {errors.slug ? <p className="mt-1 text-xs text-danger">{errors.slug}</p> : <p className="mt-1 truncate text-xs text-ink-muted">/learn/{a.slug || '…'}</p>}
              </div>
              <div>
                <Label htmlFor="art-seot">Search title <span className="font-normal text-ink-muted">({lang.toUpperCase()})</span></Label>
                <Input id="art-seot" value={tr.seoTitle ?? ''} onChange={(e) => setTr({ seoTitle: e.target.value })} maxLength={70} placeholder={tr.title} />
                <Counter n={(tr.seoTitle ?? '').length} max={70} />
              </div>
              <div>
                <Label htmlFor="art-seod">Search description</Label>
                <Textarea id="art-seod" rows={3} value={tr.seoDescription ?? ''} onChange={(e) => setTr({ seoDescription: e.target.value })} maxLength={170} placeholder={tr.excerpt ?? ''} />
                <Counter n={(tr.seoDescription ?? '').length} max={170} />
              </div>
              <div className="rounded-lg border border-line bg-white p-3" aria-label="Search result preview">
                <p className="truncate text-xs text-ink-muted">{SITE_URL.replace(/^https?:\/\//, '')} › learn › {a.slug || '…'}</p>
                <p className="mt-0.5 line-clamp-1 text-base text-[#1a0dab]">{seoTitle}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{seoDesc}</p>
              </div>
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-sand-50/60 p-4">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const Counter = ({ n, max }: { n: number; max: number }) => <p className={cn('mt-1 text-right text-xs tabular-nums', n > max * 0.9 ? 'text-warning' : 'text-ink-muted')}>{n}/{max}</p>;

function CoverPicker({ value, onChange }: { value: { id: string; url: string } | null; onChange: (v: { id: string; url: string } | null) => void }) {
  const [busy, setBusy] = React.useState(false);
  const ref = React.useRef<HTMLInputElement>(null);
  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('The image is larger than 5 MB');
    setBusy(true);
    try { onChange(await api.media.upload(file, file.name)); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  };
  return value?.url ? (
    <div className="relative overflow-hidden rounded-lg border border-line bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={value.url} alt="" className="max-h-56 w-full object-contain" />
      <div className="absolute top-2 right-2 flex gap-1">
        <button type="button" onClick={() => ref.current?.click()} className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium shadow hover:text-brand-700">Replace</button>
        <button type="button" onClick={() => onChange(null)} className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium shadow hover:text-danger"><X className="size-3.5" aria-hidden />Remove</button>
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
    </div>
  ) : (
    <label className="flex aspect-[16/9] cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line bg-white text-sm text-ink-muted hover:border-brand-300 hover:bg-brand-50">
      {busy ? <Spinner /> : <ImagePlus className="size-6 shrink-0 text-brand-700" aria-hidden />}
      <span className="font-medium text-ink">{busy ? 'Uploading…' : 'Upload image'}</span>
      <span className="text-xs">JPG, PNG or WebP, up to 5 MB</span>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
    </label>
  );
}
