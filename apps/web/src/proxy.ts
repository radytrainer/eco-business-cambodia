import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

/** Locale negotiation and /en | /km prefixing. */
export default createMiddleware(routing);

export const config = {
  matcher: ['/((?!api|_next|_vercel|uploads|attribution|.*\\..*).*)'],
};
