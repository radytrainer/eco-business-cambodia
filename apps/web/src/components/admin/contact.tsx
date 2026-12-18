'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { toast } from 'sonner';
import type { PublicSettingsDto } from '@eco/shared-types';
import { siteContactSchema } from '@eco/validation';
import { FacebookIcon, InstagramIcon, TelegramIcon, YouTubeIcon } from '@/components/ui/brand-icons';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { api } from '@/lib/api-client';
import { AdminHeader } from './admin-shell';

const SOCIAL = [
  { key: 'facebook', label: 'Facebook', placeholder: 'facebook.com/yourpage', Icon: FacebookIcon },
  { key: 'instagram', label: 'Instagram', placeholder: 'instagram.com/yourpage', Icon: InstagramIcon },
  { key: 'youtube', label: 'YouTube', placeholder: 'youtube.com/@yourchannel', Icon: YouTubeIcon },
  { key: 'telegram', label: 'Telegram', placeholder: 't.me/yourchannel', Icon: TelegramIcon },
] as const;
type Form = Record<'contactEmail' | (typeof SOCIAL)[number]['key'], string>;

/** Public email and social links, shown in the footer, on the Contact page and in the app. */
export function AdminContact() {
  const q = useQuery({ queryKey: ['settings', 'public'], queryFn: () => api.settings.public(), refetchOnMount: 'always' });
  return (
    <>
      <AdminHeader title="Contact & social media" description="Shown in the website footer, on the Contact page and in the mobile app." />
      {q.isError ? <Alert tone="danger">{(q.error as Error).message}</Alert> : !q.data || q.isFetching ? <Skeleton className="h-96" /> : <ContactForm settings={q.data} />}
    </>
  );
}

function ContactForm({ settings }: { settings: PublicSettingsDto }) {
  const qc = useQueryClient();
  const [f, setF] = React.useState<Form>(() => ({
    contactEmail: settings.contactEmail ?? '',
    facebook: settings.social.facebook ?? '',
    instagram: settings.social.instagram ?? '',
    youtube: settings.social.youtube ?? '',
    telegram: settings.social.telegram ?? '',
  }));
  const [errors, setErrors] = React.useState<Partial<Form>>({});
  const save = useMutation({
    mutationFn: (b: unknown) => api.send<PublicSettingsDto>('PUT', '/admin/settings/contact', b),
    onSuccess: (d) => { toast.success('Saved. The website shows the change within about 2 minutes.'); qc.setQueryData(['settings', 'public'], d); },
    onError: (e) => toast.error((e as Error).message),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { contactEmail, ...social } = f;
    const r = siteContactSchema.safeParse({ contactEmail, social });
    if (!r.success) return setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path.at(-1)), i.message])));
    setErrors({});
    // Show the links as they are stored (https:// added).
    setF({ contactEmail: r.data.contactEmail ?? '', facebook: r.data.social.facebook ?? '', instagram: r.data.social.instagram ?? '', youtube: r.data.social.youtube ?? '', telegram: r.data.social.telegram ?? '' });
    save.mutate(r.data);
  };
  const bind = (k: keyof Form) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });
  return (
    <Card className="max-w-2xl">
      <CardBody>
        <form className="space-y-5" onSubmit={submit} noValidate>
          <Field id="ct-email" label="Public email" help="Visitors write to this address. Make sure someone reads it." error={errors.contactEmail}>
            <Input type="email" placeholder="hello@example.com" {...bind('contactEmail')} />
          </Field>
          {SOCIAL.map(({ key, label, placeholder, Icon }) => (
            <Field key={key} id={`ct-${key}`} label={<span className="inline-flex items-center gap-2"><Icon className="size-4" />{label}</span>} error={errors[key]}>
              <Input type="url" inputMode="url" placeholder={placeholder} {...bind(key)} />
            </Field>
          ))}
          <p className="text-sm text-ink-muted">Leave a box empty to hide it from visitors.</p>
          <Button type="submit" loading={save.isPending}>Save changes</Button>
        </form>
      </CardBody>
    </Card>
  );
}
