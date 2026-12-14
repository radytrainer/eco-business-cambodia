# 01 — Existing Website Analysis

**Site:** https://www.eco-business-cambodia.com/
**Analysed:** 2026-12-11 (from the public sitemap and the raw HTML of each listed page)
**Status:** Draft for review

## 1. Method and limits

- All 26 URLs in `sitemap.xml` were downloaded and their page configuration was inspected.
- The site is built on **Softr**, a no-code tool. The HTML has the page layout, menus and fixed text. The records (businesses, recyclers, articles, events) are loaded in the browser from a linked **Airtable** base. They are **not** in the HTML, so we could not count listings or read their fields.
- **To finish this analysis we need:** read access to the Airtable base (or a CSV export of each table) and the Softr admin view. See the open questions in [02-requirements-and-feature-spec.md](02-requirements-and-feature-spec.md#11-open-questions-for-the-owner).

## 2. Platform and technology

| Item | Observed |
|---|---|
| Site builder | Softr (`<!-- This website/webapp was created in Softr -->`), last published 2026-11-16 |
| Data source | Airtable (referenced in the page bundle; one table is named `Survey`) |
| Styling | Bootstrap 4.6.2, Hind font, accent colour `#e56766`, headings `#095876` |
| Maps | A **Google My Maps** embed on the homepage, plus the Google Maps JavaScript API with Places |
| Analytics | Google tag (gtag) |
| Forms | Softr forms. HubSpot is also referenced in the bundle (its use is unconfirmed) |
| Icons | Font Awesome |
| Languages | English only (`lang="en-US"`). Khmer is mentioned but there is no Khmer version of the site |
| SEO | Default Softr OG text ("Made with Softr…"), default OG image, a generic title. Detail pages are generic templates (`item-detail-*`) that take a record ID |
| Accounts | Softr user-account blocks are present (log in/out icon). The public site does not seem to need an account |

> **Security note for handover:** the pages contain a Google Maps API key. It must be **rotated or restricted by the current owner** at handover, and the new platform must not reuse it.

## 3. Page inventory

| # | URL | Title | Purpose / blocks |
|---|---|---|---|
| 1 | `/` | Eco Business and Information | Hero, four-column grid of sections (Eco-Biz Directory, Eco-Resources, Environmental Info, Eco Calculators), Google My Maps embed, contact form ("Comments or Suggestions?"), partner logos ("Proudly supported by"), footer |
| 2 | `/eco-biz-directory` | Eco-Biz Directory Landing | Introduction and links to each directory section, plus a "nominate a business" CTA |
| 3 | `/eco-businesses` | Eco-businesses – businesses | Table/list of retail and eco-product businesses (Airtable) |
| 4 | `/eco-businesses-f-b` | Eco-businesses – F&B | Table of food and drink businesses |
| 5 | `/eco-businesses-accom` | Eco-businesses – Accom | Table of hotels, hostels and guesthouses |
| 6 | `/item-detail-businesses` | item-detail-businesses | Business detail page with image slider, email and Facebook links |
| 7 | `/item-detail` | F&B Details Page | F&B detail page with image slider |
| 8 | `/add-a-business` | Add a business | Three nomination CTAs: general business, F&B, accommodation (external or Softr forms) |
| 9 | `/eco-resources` | Eco-resources landing | Links to recyclers, repair shops, organisations, DIY |
| 10 | `/recyclers` | Recyclers | Table of recyclers, plus a form block |
| 11 | `/item-detail-recycler` | item-detail-recycler | Recycler detail page |
| 12 | `/repair-shops` | Repair-shops | Table of repair shops |
| 13 | `/water-refill-stations` | Water Refill Stations | Table of refill stations, plus "Add Your Location!" CTA |
| 14 | `/eco-organisations` | eco-organisations | Sliding cards of local and international eco organisations |
| 15 | `/diy` | DIY eco-projects | Cards with images or videos |
| 16 | `/environmental-info` | Environmental Info landing | Links to articles, publications, videos, infographics |
| 17 | `/articles` | Articles | Searchable list of articles |
| 18 | `/publications` | Publications | Table of publications (files) |
| 19 | `/videos` | Environmental Videos | Video cards ("See more videos") |
| 20 | `/infographics` | Infographics | Table of infographics (images) |
| 21 | `/eco-calculators` | Eco Calculators | Custom code with two groups: **For Individuals** and **For Businesses**. Each calculator is opened by a `calculatorid` link |
| 22 | `/eco-events` | Eco Events | Sliding cards of events |
| 23 | `/about-us` | About Us | Owner profile (Only One Planet), projects, campaigns, partner logos, "Help Us Keep This Site Relevant!", products CTA |
| 24 | `/making-eco-actions-easy-in-cambodia` | Making Eco Actions Easy in Cambodia | Marketing page. It still contains **template placeholder text** (lorem-style sentences) |
| 25 | `/impact-hub` | Impact Hub | Centred text with video |
| 26 | `/test-features` | test features | **Test page published by mistake.** Do not migrate |

## 4. Navigation (header)

- **Eco-Biz Directory**: Eco-Businesses, Food and Drink, Accommodation, Add a business
- **Eco-Resources**: Recyclers, Repair Shops, Water Refill Stations, Eco-organisations, Eco-DIY projects
- **Environmental Info**: Articles, Publications, Videos, Infographics
- **Eco Calculators**
- **About Us**

Footer: quick links, social links (Facebook, Instagram, YouTube, X/Twitter), the copyright notice. One footer link is a placeholder, `facebook.com/mycompany`.

## 5. Current taxonomy and how it maps to the new categories

| Current site section | Proposed category in the new platform |
|---|---|
| Eco-Businesses (retail) | Eco-friendly Products / Reusable Products / Sustainable Packaging |
| Food and Drink | Sustainable Restaurants and Cafes |
| Accommodation | **Not in the readme list.** We propose adding "Sustainable Accommodation" |
| Recyclers | Recyclers / Recycling Collection Points |
| Repair Shops | Repair Shops |
| Water Refill Stations | **Not in the readme list.** We propose adding "Water Refill Stations", or modelling it as a service |
| Eco-organisations | Environmental Organizations |
| Eco Events | **Not in the readme list.** We propose an Events content type |
| DIY, Videos, Infographics, Publications, Articles | Educational content (CMS content types) |

## 6. Ownership and attribution found

| Item | Observed |
|---|---|
| Copyright notice | `© 2025 Eco-business. All rights reserved.` |
| Operating organisation | **Only One Planet** (Cambodia), a social enterprise. Facebook `onlyoneplanetkh`, Instagram `onlyoneplanetcambodia`, X `OnlyOnePlanet3`, plus a YouTube channel |
| Partner/sponsor named in text | **SHE Investments**, which supported the Phnom Tamao plastics training in August 2022 |
| Partner logo blocks | "Proudly supported by" (homepage) and "Our Partners" (About). The logos are images whose names are not in the HTML. **We need the list from the owner** |
| Owner projects mentioned | Pay It Forward Glass Recycling, Phnom Tamao Plastics Training, Monthly Meet Ups, Our Campaigns, Our Products |
| Third-party content | Publications, videos and infographics are described as "curated from reliable and unbiased sources". These are probably **third-party works**, and each one needs its source and licence recorded |
| Map data | The Google My Maps embed is owned by a Google account. The map points must be exported with the owner's permission |

## 7. Quality issues to fix in the rebuild

1. No Khmer language version.
2. Weak SEO: default Softr metadata, generic detail URLs, and records rendered in the browser so search engines may not index them.
3. Placeholder or test content is published (`/test-features`, lorem text, the `facebook.com/mycompany` link).
4. Businesses are nominated through forms. There are no owner accounts, verification workflow or moderation queue.
5. Directory data is split across separate tables per section, with no shared taxonomy or location model.
6. The map is a hand-maintained Google My Maps embed, not generated from directory data.
7. Calculators have no documented method or assumptions (to be checked once we can see them).
8. An unrestricted API key is visible in the page.
