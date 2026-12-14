'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ApiError } from '@eco/api-client';
import { z } from 'zod';
import { forgotPasswordSchema, loginSchema, passwordSchema, registerSchema, type ForgotPasswordInput, type LoginInput, type RegisterInput } from '@eco/validation';
import { Link, useRouter } from '@/i18n/navigation';
import { useAuth } from '@/components/providers';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';

function useNext() {
  const sp = useSearchParams();
  const next = sp.get('next');
  // Only allow same-site relative redirects (prevents open redirects)
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/account';
}

export function LoginForm() {
  const t = useTranslations('auth');
  const { login } = useAuth();
  const router = useRouter();
  const next = useNext();
  const [error, setError] = React.useState<string | null>(null);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const e = form.formState.errors;
  return (
    <form className="space-y-4" noValidate onSubmit={form.handleSubmit(async (v) => {
      setError(null);
      try {
        const u = await login(v);
        toast.success(t('welcome', { name: u.name }));
        router.replace(next);
      } catch (err) {
        setError(err instanceof ApiError && err.status === 401 ? t('loginFailed') : err instanceof ApiError ? err.message : t('loginFailed'));
      }
    })}>
      {error && <Alert tone="danger">{error}</Alert>}
      <Field id="l-email" label={t('email')} error={e.email?.message}><Input type="email" autoComplete="email" {...form.register('email')} /></Field>
      <Field id="l-pass" label={t('password')} error={e.password?.message}><Input type="password" autoComplete="current-password" {...form.register('password')} /></Field>
      <p className="-mt-2 text-right text-sm"><Link href="/forgot-password">{t('forgotLink')}</Link></p>
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>{t('loginTitle')}</Button>
      <p className="text-center text-sm text-ink-muted">{t('noAccount')} <Link href={`/register?next=${encodeURIComponent(next)}`}>{t('registerTitle')}</Link></p>
    </form>
  );
}

export function RegisterForm({ locale }: { locale: 'en' | 'km' }) {
  const t = useTranslations('auth');
  const { register: signUp } = useAuth();
  const router = useRouter();
  const next = useNext();
  const [error, setError] = React.useState<string | null>(null);
  const form = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), defaultValues: { locale } });
  const e = form.formState.errors;
  return (
    <form className="space-y-4" noValidate onSubmit={form.handleSubmit(async (v) => {
      setError(null);
      try {
        const u = await signUp(v);
        toast.success(t('welcome', { name: u.name }));
        router.replace(next);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : String(err));
      }
    })}>
      {error && <Alert tone="danger">{error}</Alert>}
      <Field id="r-name" label={t('name')} error={e.name?.message}><Input autoComplete="name" {...form.register('name')} /></Field>
      <Field id="r-email" label={t('email')} error={e.email?.message}><Input type="email" autoComplete="email" {...form.register('email')} /></Field>
      <Field id="r-pass" label={t('password')} error={e.password?.message} help={t('passwordHelp')}><Input type="password" autoComplete="new-password" {...form.register('password')} /></Field>
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>{t('registerTitle')}</Button>
      <p className="text-center text-sm text-ink-muted">{t('haveAccount')} <Link href={`/login?next=${encodeURIComponent(next)}`}>{t('loginTitle')}</Link></p>
    </form>
  );
}

export function ForgotPasswordForm({ locale }: { locale: 'en' | 'km' }) {
  const t = useTranslations('auth');
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const form = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) });
  if (sent) return <Alert tone="success">{t('forgotSent')}</Alert>;
  return (
    <form className="space-y-4" noValidate onSubmit={form.handleSubmit(async (v) => {
      setError(null);
      try {
        await api.auth.forgotPassword(v, locale);
        setSent(true);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : String(err));
      }
    })}>
      <p className="text-sm text-ink-muted">{t('forgotIntro')}</p>
      {error && <Alert tone="danger">{error}</Alert>}
      <Field id="f-email" label={t('email')} error={form.formState.errors.email?.message}><Input type="email" autoComplete="email" {...form.register('email')} /></Field>
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>{t('sendLink')}</Button>
      <p className="text-center text-sm"><Link href="/login">{t('backToLogin')}</Link></p>
    </form>
  );
}

export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const [error, setError] = React.useState<string | null>(token ? null : t('resetInvalid'));
  const schema = React.useMemo(
    () => z.object({ password: passwordSchema, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: t('passwordMismatch') }),
    [t],
  );
  const form = useForm<{ password: string; confirm: string }>({ resolver: zodResolver(schema) });
  const e = form.formState.errors;
  return (
    <form className="space-y-4" noValidate onSubmit={form.handleSubmit(async (v) => {
      setError(null);
      try {
        await api.auth.resetPassword({ token, password: v.password });
        toast.success(t('resetDone'));
        router.replace('/login');
      } catch (err) {
        setError(err instanceof ApiError && err.status === 400 ? t('resetInvalid') : err instanceof ApiError ? err.message : String(err));
      }
    })}>
      {error && <Alert tone="danger">{error} <Link href="/forgot-password">{t('forgotLink')}</Link></Alert>}
      <Field id="rp-pass" label={t('newPassword')} error={e.password?.message} help={t('passwordHelp')}><Input type="password" autoComplete="new-password" {...form.register('password')} /></Field>
      <Field id="rp-confirm" label={t('confirmPassword')} error={e.confirm?.message}><Input type="password" autoComplete="new-password" {...form.register('confirm')} /></Field>
      <Button type="submit" className="w-full" disabled={!token} loading={form.formState.isSubmitting}>{t('resetSubmit')}</Button>
    </form>
  );
}
