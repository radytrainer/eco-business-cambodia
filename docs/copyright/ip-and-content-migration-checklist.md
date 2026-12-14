# IP and Content Migration Checklist

**For:** Administrator / legal review before any data or content migration (Phase 7)
**Status:** Draft. Every item starts as **Unconfirmed** until the owner provides documents.

Status values: `Unconfirmed` · `Transferred` (covered by the acquisition agreement) · `Licensed` (written licence on file) · `Permission needed` · `Do not migrate`

## A. Ownership and agreements

| # | Item | Status | Evidence / notes |
|---|---|---|---|
| A1 | Signed acquisition agreement that lists the assets transferred | Unconfirmed | |
| A2 | Domain `eco-business-cambodia.com` transferred to the new owner | Unconfirmed | |
| A3 | Brand name "Eco-Business Cambodia" / "Eco-business" and logo | Licensed (verbal) | Logo supplied by the project lead on 2026-12-13 and shown in the footer as "Original platform". Attach written confirmation. |
| A4 | Required copyright and attribution wording agreed in writing | Unconfirmed | Current footer: "© 2025 Eco-business. All rights reserved." |
| A5 | Relationship with Only One Planet (the current operator): attribution required? for how long? | Unconfirmed | |
| A6 | Social media accounts (Facebook, Instagram, YouTube, X): transferred, linked, or kept by the seller | Unconfirmed | |
| A7 | Permission to migrate the old site's listings and content | Licensed (verbal) | Project lead confirmed on 2026-12-12 that the owner gave permission to build the new site with the old site's content. **Get it in writing** and attach it here. Imported records carry `LICENSED` and this note; see [old-site import](../database/old-site-import.md). |

## B. Data

| # | Item | Status | Notes |
|---|---|---|---|
| B1 | Airtable base export: business listings (general, F&B, accommodation) | Unconfirmed | Business-provided data may include personal contact details. Confirm the consent basis |
| B2 | Recyclers, repair shops, water refill stations, eco organisations | Unconfirmed | |
| B3 | Survey table (`Survey`) | Unconfirmed | May contain personal data. **Do not migrate** unless needed and lawful |
| B4 | Google My Maps points (homepage map) | Unconfirmed | Export as KML from the owner's Google account |
| B5 | Business photos and logos inside listings | Permission needed | Usually owned by each business. Ask businesses to confirm when they claim their listing |
| B6 | Contact form submissions and user accounts | Do not migrate | Users must sign up again on the new platform |

## C. Content

| # | Item | Status | Notes |
|---|---|---|---|
| C1 | Owner-written page text (About, landing pages, project descriptions) | Unconfirmed | |
| C2 | Articles | Unconfirmed | For each item: original author, written by the owner or third party? |
| C3 | Publications (files) | Permission needed | Probably third-party. Link to the original source instead of re-hosting, unless licensed |
| C4 | Videos | Permission needed | Embed from the original platform only |
| C5 | Infographics | Permission needed | Record the creator and licence for each one |
| C6 | DIY projects | Unconfirmed | |
| C7 | Events | Unconfirmed | Past events: archive or drop? |
| C8 | Eco calculators: logic, coefficients, text | Unconfirmed | We will reimplement them; we need the owner's methodology or sources |
| C9 | Partner/sponsor logos (SHE Investments and others) | Partly licensed (verbal) | Impact Hub Phnom Penh (owner & operator) and Passerelles Numériques (development partner): logos supplied by the project lead on 2026-12-13, recorded as `LICENSED` with a note. Each must still confirm the relationship and logo use in writing. Others: permission needed. |
| C10 | Photography and illustrations on landing pages | Unconfirmed | Could be Softr stock or third-party. Replace them if the licence is unclear |

## D. Do not copy

| # | Item | Reason |
|---|---|---|
| D1 | Softr templates, page configuration, scripts | Softr's property; not transferable |
| D2 | Placeholder or test content (`/test-features`, lorem text, `facebook.com/mycompany`) | Not real content |
| D3 | API keys and analytics IDs found in the old pages | Old credentials. The seller must rotate or revoke the Google Maps key |
| D4 | Bootstrap, Font Awesome or other bundled third-party assets from the old site | The rebuild uses its own stack |

## E. Migration process controls

- [ ] Every imported record has `source`, `original_id`, `original_author`, `licence`, `permission_status`, `migrated_at` and `migrated_by` filled in.
- [ ] Migration log kept in `migration_records`, plus a signed summary report.
- [ ] Import run with `import:legacy` (see [legacy import guide](../database/legacy-import.md)): dry-run report reviewed and kept with the signed summary before `--commit`.
- [ ] Imported business listings start as **submitted and unverified** (in the moderation queue). Use `--status PUBLISHED` only for a batch that has already been reviewed. A listing becomes verified only after review or a successful ownership claim.
- [ ] Businesses are told they have been listed and can claim or remove their listing.
- [ ] Attribution text is shown on migrated content where the source requires it.
- [ ] `ATTRIBUTION.md` in the repository lists all inherited assets and their licences.
- [ ] Final sign-off by the owner's representative before go-live.

| Sign-off | Name | Date |
|---|---|---|
| Original owner representative | | |
| Acquirer / project owner | | |
| Technical lead | | |
