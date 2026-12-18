# Installable website (PWA)

Visitors can install the website on a phone or computer. It gets its own icon, opens in its own window, and shows pages they already opened when there is no internet.

## How visitors install it

| Device | Steps |
|---|---|
| Android (Chrome, Edge, Samsung Internet) | Tap **Install app** on the card or at the bottom of the page |
| iPhone and iPad | Tap **Share** in the browser, then **Add to Home Screen** |
| Computer (Chrome, Edge) | Click **Install app** at the bottom of the page, or the install icon in the address bar |

The card appears on phones from the second page of a visit. After closing it, visitors do not see it again for 60 days. The button at the bottom of the page stays.

## What works without internet

- Up to 40 recently opened public pages, with their images. They may be out of date, and a bar at the top says so.
- Other pages show "You are offline" in English or Khmer, and reload by themselves when the connection returns.
- Searching, signing in, sending forms and map tiles need internet.

Account, dashboard, admin and sign-in pages, and API answers, are never saved by the service worker.

## For developers

| File (in `apps/web`) | Purpose |
|---|---|
| `src/app/manifest.ts` | Name, colours, icons and shortcuts |
| `public/icons/` | App icons. Replace all four together to change the icon. |
| `public/sw.js` | Service worker: what is saved and for how long |
| `public/offline.html` | Offline page |
| `src/components/pwa/` | Install button and card, offline bar |

- **HTTPS is required** (localhost also works).
- The service worker runs in production builds only. `pnpm dev` removes it, so old files never hide code changes.
- A new release needs no extra step: pages always come from the network first. To clear everything saved on visitors' devices, change `VERSION` in `public/sw.js`.
- To switch offline support off, do not just delete `sw.js`. Publish a version that clears its caches and calls `self.registration.unregister()`.
- Test against a production build: `E2E_BASE_URL=http://localhost:3100 pnpm --filter @eco/web exec playwright test e2e/pwa.spec.ts`.

Web push notifications are not included.
