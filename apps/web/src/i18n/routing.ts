import { defineRouting } from 'next-intl/routing';
import { LOCALES } from '@eco/shared-types';

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: 'en',
  localePrefix: 'always',
});
