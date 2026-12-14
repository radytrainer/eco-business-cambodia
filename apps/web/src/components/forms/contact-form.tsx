'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { BriefcaseBusiness, CalendarDays, CheckCircle2, Handshake, MessageCircleQuestion, Newspaper, PencilLine, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { CONTACT_TOPICS, contactSchema, type ContactInput, type ContactTopic } from '@eco/validation';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/form';
import { cn } from '@/lib/utils';

const TOPIC_ICON: Record<ContactTopic, typeof Send> = {
  general: MessageCircleQuestion, listing: BriefcaseBusiness, correction: PencilLine, event: CalendarDays, partnership: Handshake, press: Newspaper,
};
const MAX = 3000;

export function ContactForm({ initialTopic = 'general' }: { initialTopic?: ContactTopic }) {
  const t = useTranslations('contact');
  const tc = useTranslations('common');
  const form = useForm<ContactInput>({ resolver: zodResolver(contactSchema), defaultValues: { topic: initialTopic, name: '', email: '', message: '' } });
  const m = useMutation({ mutationFn: (v: ContactInput) => api.contact(v) });
  const topic = form.watch('topic') ?? 'general';
  const length = (form.watch('message') ?? '').length;

  if (m.isSuccess) {
    return (
      <div className="flex flex-col items-center py-10 text-center" role="status">
        <span className="grid size-16 place-items-center rounded-full bg-brand-100 text-brand-700"><CheckCircle2 className="size-8" aria-hidden /></span>
        <h2 className="mt-4 text-2xl font-semibold">{t('sentTitle')}</h2>
        <p className="mt-2 max-w-sm text-ink-muted">{t('sent')}</p>
        <Button type="button" variant="outline" className="mt-6" onClick={() => { m.reset(); form.reset({ topic: 'general', name: '', email: '', message: '' }); }}>{t('sendAnother')}</Button>
      </div>
    );
  }

  const e = form.formState.errors;
  return (
    <form className="space-y-5" onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate>
      {m.isError && <Alert tone="danger">{tc('error')}</Alert>}

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">{t('topicLabel')}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CONTACT_TOPICS.map((k) => {
            const Icon = TOPIC_ICON[k];
            const on = topic === k;
            return (
              <label key={k} className={cn('flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition focus-within:ring-2 focus-within:ring-brand-500', on ? 'border-brand-600 bg-brand-50 font-medium text-brand-900' : 'border-line bg-white text-ink hover:border-brand-300')}>
                <input type="radio" value={k} className="sr-only" {...form.register('topic')} />
                <Icon className={cn('size-4 shrink-0', on ? 'text-brand-700' : 'text-ink-muted')} aria-hidden />
                <span className="leading-tight">{t(`topic_${k}`)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="c-name" label={t('name')} error={e.name && t('errName')} required><Input autoComplete="name" {...form.register('name')} /></Field>
        <Field id="c-email" label={t('email')} error={e.email && t('errEmail')} required><Input type="email" autoComplete="email" {...form.register('email')} /></Field>
      </div>
      <Field id="c-msg" label={t('message')} error={e.message && t('errMessage')} required help={<span className="tabular-nums">{t('chars', { n: length, max: MAX })}</span>}>
        <Textarea rows={7} maxLength={MAX} placeholder={t(`placeholder_${topic}`)} {...form.register('message')} />
      </Field>
      {/* Honeypot: hidden from people, bots fill it in. */}
      <input type="text" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden {...form.register('website')} />

      <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-muted">{t('privacy')}</p>
        <Button type="submit" loading={m.isPending} className="shrink-0"><Send className="size-4" aria-hidden />{t('send')}</Button>
      </div>
    </form>
  );
}
