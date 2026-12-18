# Admin & moderator guide

Open **Admin** from the account menu. Moderators see Overview, Businesses and Moderation. Admins also see users, content, categories, calculators, attribution and exports.

## Daily moderation
| Queue | Where | What to do |
|---|---|---|
| New listings | Businesses → status *SUBMITTED* | Check the name, category, location pin and photos. **Approve** publishes the listing. **Reject** needs feedback that the owner will see. |
| Owner edits | Moderation → Change requests | Compare the proposed text and contact details. Approving publishes them immediately. |
| Ownership claims | Moderation → Ownership claims | **Verify independently** (call the listed phone number, check a business licence) before approving. Approving transfers ownership. |
| Reports | Moderation → Reports | *Start review* → fix the listing (Edit) → *Resolve* with a note, or *Dismiss*. A closed report can be reopened. |

Every card has a **⋯** menu (top right) with its decisions plus *View public page*, *Open listing editor* and email/copy the person who sent it. An orange dot marks items still waiting for a decision.

Owner edits include **eco-actions**: check they are plausible for the type of business (a repair shop claiming "refillable soap and shampoo" deserves a question). Manage the eco-action list itself in **Taxonomy → Eco-actions**: add new ones, set their group and order, or *Hide* one to remove it from every profile and filter without deleting the data.

Each category belongs to one **directory group** (Food & Drink, Accommodation or Eco-Businesses). Change it with the *Directory group* dropdown in **Taxonomy → Categories**; new categories default to Eco-Businesses. The group decides where the category appears in the *Eco-Biz Directory* menu, the directory tabs and the home page.

### Reviewing new listings
In **Businesses**, submitted listings have a **Review** button (filter *SUBMITTED* to see only those). It opens a panel with everything the owner entered: photos, categories, English and Khmer text, contact details, the pin on a map, eco-actions and opening hours. Click any business name to open the same panel.

- At the top, a checklist shows what is **missing**. Red items make a listing hard to trust or find: no way to contact the business, no photo, no English description, or a pin that is only the province centre. Amber items are worth asking for: Khmer name and description, address, district, phone, eco-actions, opening hours. Click an item to jump to it; sections with gaps are coloured the same way.
- **Approve & publish** makes the listing public and tells the owner.
- **Reject with feedback** asks what needs to change. The text starts with the missing items, written as a request to the owner; edit it as you like. The owner sees it and can fix and resubmit.
- If the panel says **Location is approximate**, use **Set exact pin…** first when you can. **Approve & publish** still works after a confirmation; the listing then stays in the *waiting for a map pin* list (marked *published*) until its pin is set.

### Listings that need a map pin
Some listings imported from the old site had no map pin, so they were placed at the centre of their district or province and kept **Submitted** (not public). They are listed under **Migration → Listings that need an exact pin**. For each one:

1. Click **Set pin**. The dialog has links to search the business on Google Maps, and to its Facebook page or website when known.
2. In Google Maps, right-click the exact place and copy the coordinates, or copy the page link. Paste either into the box: the pin moves there. You can also drag the pin or click the map.
3. **Save pin only** keeps the listing private; **Save pin & publish** makes it public at once.

Pins outside Cambodia are refused. A business that only exists online (for example a Facebook group with no shop) has no place on the map: leave it in the list or archive it.

**Verify** a business only after a site visit, a phone check or document proof. Verified listings show a badge and rank higher.

## Content
- **Articles:** write the body in the HTML field; unsafe markup is removed automatically. Fill in *Source & rights*. **Only content marked Owned, Transferred or Licensed can be published.** Use *Permission needed* for anything copied from the old site until rights are confirmed.
- **Events:** add a title, start time and location. Past events move to the *Past* section automatically.

## Attribution & logos
- The original owner's logo and copyright credit are **locked**. Only a super admin with the attribution permission can change them, and only with documented authorisation.
- Add partner, sponsor or additional attribution logos under *Attribution & settings → Add a logo*. Record where the logo-use permission came from in *Internal notes*.
- Every active logo appears in the footer band **Behind this platform** and on the About page, with a short **caption** (English and Khmer) such as "Development partner". Set it when adding a logo, or with **Caption** on an existing one. The original owner always comes first.

## Calculators
Only the **Coffee Shop Cup** and **Hotel Water Bottle** calculators are shown, as on the old website; the other five are retired in the code (`RETIRED_CALCULATORS`) and hidden here.

Coefficients start as illustrative placeholders. Replace them with sourced values, and under each number fill in where it comes from: the source name, a link and the year. Numbers marked *Needs a source* still show visitors a note that they are illustrative. Saving creates a new version, and results already shared keep the version they were calculated with.

## Users & roles
- Roles: User → Business owner (automatic when someone adds a business) → Moderator → Admin → Super admin.
- Admins cannot grant Admin or Super admin. Suspending a user revokes all their sessions (fully signed out within 15 minutes, when the current access token expires).
- *Role permissions* (super admin) fine-tunes what each role can do. Changes take effect within 5 minutes.

## Contact & social media

Change the public email address and the Facebook, Instagram, YouTube and Telegram links under **Admin → Contact & social media** (admins and super admins). They appear in the website footer, on the Contact page and in the mobile app. Leave a box empty to hide that item. The website shows a change within about 2 minutes; the app within about an hour, or after it is restarted.

## Contact messages

Messages from the public contact form arrive under **Admin → Contact messages**, filtered by *Open*, *Handled* or *All*. Use the **⋯** menu to *Reply by email* (opens your mail app with the message quoted), copy the address or text, *Mark as handled* / *Mark as open*, or *Delete…* (for spam; cannot be undone).

## Exports
CSV or Excel downloads of businesses, users and reports. Exports contain personal data: store them securely and delete them when you no longer need them.

## Events

**Admin → Articles & events → Events** (or `/admin/content?tab=events`).

- Filter by **Upcoming**, **Past**, **Drafts** or **All**, and search by title or place. Each row shows the date, status, and tags such as *demo*, *ended* or *no Khmer title*.
- **New event** / **Edit** opens the editor: English and Khmer title, web address (filled from the title), start and end date and time (Cambodia time, UTC+7), location, a "more information" link, English and Khmer description, and a cover image. A preview shows how the date and place will read.
- Save as **Draft** to prepare an event without showing it, or **Published** to show it on the Events page. **Unpublish** hides it again without deleting it; **Delete** removes it from the site.
- The end must be after the start; the API refuses anything else.

## Articles, videos and infographics

**Admin → Articles & events → Articles.** **New article** or a title opens the full-page editor (`/admin/content/articles/<id>`).

- **English / Khmer** tabs for title, summary, content and search text. Khmer is optional; without it Khmer readers see the English version with a notice.
- **Content** uses a rich-text editor: headings, bold, italic, underline, strikethrough, lists, quotes, links, images (uploaded to the site), tables, dividers, undo/redo. You can paste from Word or Google Docs: formatting is kept, anything the site does not allow is removed when you save. Shortcuts: Ctrl+B / Ctrl+I / Ctrl+U, “## ” for a heading, “- ” for a list, “> ” for a quote. The footer shows the word count and reading time.
- **Tables:** the table button adds a table with 3 rows and 3 columns. Click inside it to see the options to add or delete rows and columns, choose whether the first row is a heading, or delete the table. The Tab key moves to the next cell and adds a row at the end. Tables copied from Word, Excel or Google Docs can be pasted in. Colours and column widths are not kept. On phones, wide tables scroll sideways.
- **Sidebar:** type, topic, publish date, cover image (the main image for infographics), source & rights, web address, search title/description with a Google-style preview.
- **Save draft** keeps it hidden; **Publish** / **Update** shows it on the site. Publishing needs rights marked Owned, Transferred or Licensed. Leaving the page with unsaved changes asks for confirmation.
- **Video:** paste the YouTube/Vimeo/Facebook link; a preview appears under it.

