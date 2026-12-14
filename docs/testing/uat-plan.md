# User acceptance test plan

Run on the test site (quizkh.store) and the Android app (Expo Go or a test build) before launch. Each tester works through their part on their own phone and computer, in English **and** Khmer, and notes the result in the last column: ✅ works, ❌ problem (with a screenshot and the address), or ❓ unclear.

**Testers:** at least 2 members of the public, 2 business owners, 1 moderator and 1 administrator. At least one tester should read Khmer as their first language.

## 1. Visitor (no account)

| # | Task | Expected | Result |
|---|---|---|---|
| V1 | Open the home page on a phone. Switch to ភាសាខ្មែរ and back. | All text changes language; Khmer is easy to read. | |
| V2 | Find a café in Phnom Penh that offers refills. | Directory → Food & Drink, filter by province and eco-action; the café appears. | |
| V3 | Search for a business by its Khmer name. | It is found. | |
| V4 | Open the map, zoom into Siem Reap, open a pin. | Pins group when zoomed out; the pin opens the business. | |
| V5 | Use "near me" (allow location). | Nearby businesses first, with distances. | |
| V6 | Open a business: call, open directions, open Facebook. | Each button works on the phone. | |
| V7 | Run the Coffee Shop calculator with your own numbers. | Savings shown for the first year and every year after. | |
| V8 | Run the Hotel calculator. | Same. | |
| V9 | Read an article, watch a video, open an event. | Pages load; video plays. | |
| V10 | Send a message from the Contact page. | Thank-you message shown. | |
| V11 | Report a wrong phone number on a business. | Report accepted. | |
| V12 | Open an address that does not exist (e.g. /en/xyz). | "Page not found" with a way back. | |

## 2. Business owner

| # | Task | Expected | Result |
|---|---|---|---|
| O1 | Create an account, confirm the email, sign in. | Account works; wrong password is refused. | |
| O2 | Add your business: name in English and Khmer, category, eco-actions, pin on the map, photos from the phone camera. | Saved as a draft; photos appear. | |
| O3 | Submit it for review. | Status "Submitted"; it is not public yet. | |
| O4 | After approval, change the opening hours. | The change waits for review; the public page keeps the old hours until approved. | |
| O5 | Forget your password and reset it. | Reset email arrives; new password works. | |
| O6 | Do O1–O3 in the mobile app. | Same result. | |

## 3. Moderator

| # | Task | Expected | Result |
|---|---|---|---|
| M1 | Approve one submitted business, reject another with a reason. | Approved one is public; owner sees the reason. | |
| M2 | Approve and reject owner changes. | Public page updates only after approval. | |
| M3 | Handle a visitor report. | Report closed. | |
| M4 | Migration → Listings that need an exact pin: set 3 pins from Google Maps and publish them. | Pins in the right place; listings public. | |

## 4. Administrator

| # | Task | Expected | Result |
|---|---|---|---|
| A1 | Publish an article with a photo; mark its rights. | Article public only when rights are Owned, Transferred or Licensed. | |
| A2 | Add an event. | Appears under Upcoming. | |
| A3 | Add a category and an eco-action, then hide the eco-action. | Shown, then hidden everywhere. | |
| A4 | Give a user the moderator role and remove it. | Their admin menu changes. | |
| A5 | Export businesses to Excel. | The file opens in Excel. | |
| A6 | Check the audit log for the actions above. | Each one is listed with who and when. | |
| A7 | Check the footer and About page logos and captions. | Correct partners, original owner first. | |

## Sign-off

The site is accepted when every task is ✅, or each ❌ has been fixed and retested, or the owner agrees in writing to launch with it.

| Role | Name | Date | Accepted |
|---|---|---|---|
| Owner | | | |
| Administrator | | | |
