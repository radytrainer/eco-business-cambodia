import type { MetadataRoute } from 'next';

/** Makes the website installable (see docs/guides/pwa.md). "/" and the shortcuts open in the visitor's last language. */
export default function manifest(): MetadataRoute.Manifest {
  const icon = { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' };
  return {
    id: '/',
    name: 'Eco Business Cambodia',
    short_name: 'Eco Business',
    description: 'Find eco-friendly businesses, green tips and savings calculators in Cambodia.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#2f7d4f',
    categories: ['lifestyle', 'business', 'education'],
    icons: [
      icon,
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Directory', url: '/directory', icons: [icon] },
      { name: 'Map', url: '/map', icons: [icon] },
      { name: 'Calculators', url: '/calculators', icons: [icon] },
    ],
  };
}
