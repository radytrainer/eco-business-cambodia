/**
 * Typed API client shared by web and mobile.
 * Token storage is injected so each platform can use its own secure mechanism.
 */
import type {
  AdminOverviewDto, AdminVisitorsDto,
  ApiErrorBody,
  ApiSuccess,
  EcoActionDto,
  ArticleCardDto,
  ArticleDetailDto,
  AuthTokensDto,
  BusinessCardDto,
  BusinessDetailDto,
  CalculatorDto,
  CategoryDto,
  MapMarkerDto,
  PageMeta,
  ProvinceDto,
  PublicSettingsDto,
  TaxonomyItemDto,
  UserDto,
} from '@eco/shared-types';
import type {
  BusinessUpsertInput,
  ContactInput,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  RegisterInput,
  ReportCreateInput,
  ReviewDecisionInput,
} from '@eco/validation';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export interface TokenStore {
  getAccessToken(): string | null | Promise<string | null>;
  setAccessToken(token: string | null): void | Promise<void>;
  /** Mobile stores the refresh token itself; web relies on the httpOnly cookie (return null). */
  getRefreshToken?(): string | null | Promise<string | null>;
  setRefreshToken?(token: string | null): void | Promise<void>;
}

export interface ApiClientOptions {
  baseUrl: string;
  tokens?: TokenStore;
  /** 'web' sends cookies (credentials: include); 'mobile' sends refresh token in body */
  platform?: 'web' | 'mobile' | 'server';
  fetchImpl?: typeof fetch;
  onAuthFailure?: () => void;
}

type Query = Record<string, string | number | boolean | string[] | undefined | null>;

export function toQueryString(q?: Query): string {
  if (!q) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) {
      if (v.length) p.set(k, v.join(','));
    } else p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

export interface Paged<T> {
  items: T[];
  meta: PageMeta;
}

export function createApiClient(opts: ApiClientOptions) {
  const f = opts.fetchImpl ?? fetch;
  const platform = opts.platform ?? 'web';
  let refreshing: Promise<boolean> | null = null;

  async function raw<T>(
    method: string,
    path: string,
    body?: unknown,
    init: { auth?: boolean; retry?: boolean; isForm?: boolean; headers?: Record<string, string> } = {},
  ): Promise<ApiSuccess<T>> {
    const headers: Record<string, string> = { Accept: 'application/json', ...(init.headers ?? {}) };
    if (body !== undefined && !init.isForm) headers['Content-Type'] = 'application/json';
    const token = opts.tokens ? await opts.tokens.getAccessToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await f(`${opts.baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : init.isForm ? (body as FormData) : JSON.stringify(body),
      credentials: platform === 'web' ? 'include' : undefined,
    });

    if (res.status === 401 && init.retry !== false && opts.tokens && !path.startsWith('/auth/')) {
      const ok = await refresh();
      if (ok) return raw<T>(method, path, body, { ...init, retry: false });
      opts.onAuthFailure?.();
    }

    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok || json.success === false) {
      const err = (json as ApiErrorBody).error ?? { code: 'HTTP_ERROR', message: res.statusText };
      throw new ApiError(res.status, err.code, err.message, err.details);
    }
    return json as ApiSuccess<T>;
  }

  async function refresh(): Promise<boolean> {
    if (!opts.tokens) return false;
    if (!refreshing) {
      refreshing = (async () => {
        try {
          const rt = opts.tokens!.getRefreshToken ? await opts.tokens!.getRefreshToken() : null;
          const r = await raw<AuthTokensDto>('POST', '/auth/refresh', rt ? { refreshToken: rt } : {}, {
            retry: false,
            headers: platform === 'mobile' ? { 'X-Client': 'mobile' } : {},
          });
          await opts.tokens!.setAccessToken(r.data.accessToken);
          if (r.data.refreshToken && opts.tokens!.setRefreshToken) await opts.tokens!.setRefreshToken(r.data.refreshToken);
          return true;
        } catch {
          await opts.tokens!.setAccessToken(null);
          if (opts.tokens!.setRefreshToken) await opts.tokens!.setRefreshToken(null);
          return false;
        } finally {
          setTimeout(() => (refreshing = null), 0);
        }
      })();
    }
    return refreshing;
  }

  const get = async <T>(path: string, q?: Query) => (await raw<T>('GET', path + toQueryString(q))).data;
  const getPaged = async <T>(path: string, q?: Query): Promise<Paged<T>> => {
    const r = await raw<T[]>('GET', path + toQueryString(q));
    return { items: r.data, meta: r.meta! };
  };
  const send = async <T>(method: string, path: string, body?: unknown) => (await raw<T>(method, path, body)).data;
  const authHeaders: Record<string, string> = platform === 'mobile' ? { 'X-Client': 'mobile' } : {};

  async function storeTokens(t: AuthTokensDto) {
    await opts.tokens?.setAccessToken(t.accessToken);
    if (t.refreshToken && opts.tokens?.setRefreshToken) await opts.tokens.setRefreshToken(t.refreshToken);
    return t;
  }

  return {
    raw,
    get,
    getPaged,
    send,
    refresh,
    auth: {
      register: async (b: RegisterInput) =>
        storeTokens((await raw<AuthTokensDto>('POST', '/auth/register', b, { headers: authHeaders })).data),
      login: async (b: LoginInput) =>
        storeTokens((await raw<AuthTokensDto>('POST', '/auth/login', b, { headers: authHeaders })).data),
      logout: async () => {
        const rt = opts.tokens?.getRefreshToken ? await opts.tokens.getRefreshToken() : null;
        try {
          await raw('POST', '/auth/logout', rt ? { refreshToken: rt } : {}, { retry: false });
        } finally {
          await opts.tokens?.setAccessToken(null);
          if (opts.tokens?.setRefreshToken) await opts.tokens.setRefreshToken(null);
        }
      },
      me: () => get<UserDto>('/auth/me'),
      forgotPassword: (b: ForgotPasswordInput, locale?: 'en' | 'km') =>
        raw('POST', '/auth/forgot-password', b, { retry: false, headers: locale ? { 'Accept-Language': locale } : {} }),
      resetPassword: (b: ResetPasswordInput) => raw('POST', '/auth/reset-password', b, { retry: false }),
    },
    settings: { public: () => get<PublicSettingsDto>('/settings/public') },
    taxonomy: {
      categories: () => get<CategoryDto[]>('/categories'),
      provinces: () => get<ProvinceDto[]>('/provinces'),
      services: () => get<TaxonomyItemDto[]>('/services'),
      materials: () => get<TaxonomyItemDto[]>('/materials'),
      ecoActions: () => get<EcoActionDto[]>('/eco-actions'),
    },
    businesses: {
      search: (q: Query) => getPaged<BusinessCardDto>('/businesses', q),
      map: (q: Query) => get<MapMarkerDto[]>('/businesses/map', q),
      bySlug: (slug: string, locale = 'en') => get<BusinessDetailDto>(`/businesses/${encodeURIComponent(slug)}`, { locale }),
      track: (id: string, kind: 'view' | 'contact') => send<void>('POST', `/businesses/${id}/track`, { kind }),
      report: (id: string, b: ReportCreateInput) => send<{ id: string }>('POST', `/businesses/${id}/reports`, b),
      mine: () => get<BusinessCardDto[]>('/me/businesses'),
      create: (b: BusinessUpsertInput) => send<BusinessDetailDto>('POST', '/businesses', b),
      update: (id: string, b: BusinessUpsertInput) =>
        send<{ business: BusinessDetailDto; pendingChange: boolean }>('PATCH', `/businesses/${id}`, b),
      submit: (id: string) => send<BusinessDetailDto>('POST', `/businesses/${id}/submit`),
      claim: (id: string, evidence: string) => send<{ id: string }>('POST', `/businesses/${id}/claims`, { evidence }),
      stats: (id: string) => get<{ date: string; views: number; contactClicks: number }[]>(`/businesses/${id}/stats`),
    },
    favorites: {
      list: () => get<BusinessCardDto[]>('/favorites'),
      add: (businessId: string) => send<void>('PUT', `/favorites/${businessId}`),
      remove: (businessId: string) => send<void>('DELETE', `/favorites/${businessId}`),
    },
    articles: {
      list: (q: Query) => getPaged<ArticleCardDto>('/articles', q),
      bySlug: (slug: string, locale = 'en') => get<ArticleDetailDto>(`/articles/${encodeURIComponent(slug)}`, { locale }),
      categories: () => get<{ id: string; slug: string; nameEn: string; nameKm: string }[]>('/article-categories'),
    },
    calculators: {
      list: (locale = 'en') => get<CalculatorDto[]>('/calculators', { locale }),
      bySlug: (slug: string, locale = 'en') => get<CalculatorDto>(`/calculators/${slug}`, { locale }),
      compute: (slug: string, inputs: Record<string, number>, save = false) =>
        send<{ result: unknown; shareToken?: string }>('POST', `/calculators/${slug}/compute`, { inputs, save }),
    },
    contact: (b: ContactInput) => send<{ id: string }>('POST', '/contact', b),
    media: {
      upload: async (file: Blob, filename = 'upload.jpg', altText?: string) => {
        const fd = new FormData();
        fd.append('file', file, filename);
        if (altText) fd.append('altText', altText);
        return (await raw<{ id: string; url: string }>('POST', '/media', fd, { isForm: true })).data;
      },
    },
    admin: {
      overview: () => get<AdminOverviewDto>('/admin/overview'),
      visitors: () => get<AdminVisitorsDto>('/admin/visitors'),
      review: (id: string, b: ReviewDecisionInput) => send('POST', `/admin/businesses/${id}/review`, b),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
