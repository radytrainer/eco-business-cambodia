import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/utils';

export default function robots(): MetadataRoute.Robots {
  const allow = process.env.ALLOW_INDEXING !== 'false';
  return {
    rules: allow
      ? [{ userAgent: '*', allow: '/', disallow: ['/en/admin', '/km/admin', '/en/dashboard', '/km/dashboard', '/en/account', '/km/account', '/en/login', '/km/login', '/en/register', '/km/register', '/en/forgot-password', '/km/forgot-password', '/en/reset-password', '/km/reset-password'] }]
      : [{ userAgent: '*', disallow: '/' }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
