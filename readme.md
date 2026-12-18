# PROJECT: Eco Business Cambodia – Complete Platform Rebuild

Act as a Senior Software Architect, Product Manager, UI/UX Designer, Full-Stack Developer, Mobile Developer, and Database Engineer.

We are acquiring an existing environmental business concept and planning to rebuild its digital platform from the ground up.

Existing website:
https://www.eco-business-cambodia.com/

Our goal is to develop a modern, professional, scalable environmental business directory and sustainability platform for Cambodia.

IMPORTANT:
This is a legitimate business acquisition and redevelopment project. Respect the original business owner's intellectual property, copyright, attribution requirements, branding agreements, and licensed materials.

Do not remove existing copyright notices or ownership attribution. Do not copy proprietary source code or assets unless their rights have been explicitly transferred or licensed. Identify content that needs permission before migration.

---

# 1. PROJECT OBJECTIVES

Build a complete digital ecosystem consisting of:

1. Public website.
2. Business directory platform.
3. Business owner dashboard.
4. Administrator dashboard.
5. REST API backend.
6. Android mobile application.
7. iOS mobile application.
8. Interactive map and location services.
9. Environmental calculators.
10. Business registration and verification system.

The platform should connect Cambodian people with environmentally responsible businesses, recycling services, repair shops, eco-friendly products, and sustainability initiatives.

The platform must be:
- Professional.
- Modern.
- Mobile responsive.
- SEO friendly.
- Multilingual: English and Khmer.
- Easy to manage.
- Secure.
- Scalable.
- Accessible.
- Optimized for Cambodia.

# 2. TECHNOLOGY STACK

## Frontend – Web
- Next.js (latest stable version)
- TypeScript
- Tailwind CSS
- shadcn/ui
- React Hook Form
- Zod
- TanStack Query where appropriate
- Leaflet / OpenStreetMap
- Next.js SEO and metadata

## Backend
- Node.js
- NestJS
- TypeScript
- REST API
- Swagger / OpenAPI documentation
- JWT authentication
- Role-Based Access Control (RBAC)

## Database
- PostgreSQL
- Prisma ORM
- Database migrations
- Proper indexing
- Foreign key constraints
- Audit logs

## Cache and Background Processing
- Redis
- BullMQ for background jobs
- API caching
- Rate limiting
- Session management

Redis must not be used as the permanent source of business data.

## Mobile
- React Native
- Expo
- TypeScript
- React Navigation or Expo Router
- TanStack Query
- Secure token storage
- Camera and image uploads
- GPS and location services
- Push notifications

One backend API must serve both web and mobile applications.

## Infrastructure
- Docker
- Docker Compose
- OVHcloud or AWS
- Cloudflare
- Nginx or an appropriate reverse proxy
- HTTPS
- Automated backups
- CI/CD with GitHub Actions

# 3. PUBLIC WEBSITE

Design a professional environmental platform with the following pages.

## A. Homepage
- Professional hero section.
- Search businesses and services.
- Explore environmental categories.
- Featured businesses.
- Recently added businesses.
- Interactive map preview.
- Environmental initiatives.
- Sustainability statistics.
- Popular recycling locations.
- Popular repair services.
- Join as a business.
- Educational articles.
- Footer with contact and copyright information.

## B. Business Directory

Create a searchable directory of environmentally responsible businesses.

Categories:

1. Recyclers.
2. Recycling Collection Points.
3. Repair Shops.
4. Eco-friendly Products.
5. Sustainable Packaging.
6. Reusable Products.
7. Environmental Organizations.
8. Waste Management Services.
9. Sustainable Restaurants and Cafes.
10. Green Initiatives.

Features:
- Search by business name.
- Search by category.
- Search by province and city.
- Search by location.
- Filter by business type.
- Filter by verified status.
- Filter by services.
- Map and list views.
- Pagination.
- Sorting.
- Business profile pages.

## C. Business Profile

Each business should have:

- Business name.
- Logo.
- Cover image.
- Business description.
- Business category.
- Contact information.
- Phone number.
- Email.
- Website.
- Facebook.
- Telegram.
- Address.
- Province.
- District.
- GPS coordinates.
- Opening hours.
- Services.
- Accepted recyclable materials, where applicable.
- Photos.
- Verification status.
- Map location.
- Last updated date.

Allow users to:
- Contact businesses.
- View directions.
- Share business profiles.
- Report incorrect information.
- Suggest information updates.

## D. Interactive Map

Use Leaflet and OpenStreetMap.

Requirements:
- Display businesses on a map.
- Custom markers by category.
- Cluster markers.
- Search around a location.
- Filter businesses by category.
- Display business information in map popups.
- Switch between map and list.
- Mobile-friendly map.
- Get current location with user permission.
- Directions through supported external mapping services.

## E. Business Registration

Allow business owners to:
- Register accounts.
- Create business profiles.
- Upload images.
- Add services.
- Set GPS locations.
- Manage opening hours.
- Submit profiles for verification.
- Edit their information.
- View profile statistics.

New business profiles must be reviewed before receiving verified status.

## F. Environmental Calculators

Build interactive environmental calculators.

Examples:
- Plastic bottle consumption calculator.
- Single-use coffee cup calculator.
- Plastic bag usage calculator.
- Waste reduction calculator.
- Reusable packaging savings calculator.

Display:
- Estimated waste reduction.
- Estimated money savings.
- Environmental impact.
- Visual charts.
- Shareable results.

Clearly explain assumptions and calculation methodology. Do not present estimates as independently verified environmental measurements.

## G. Educational Content

Create a content management system for:
- Environmental articles.
- Recycling guides.
- Waste reduction tips.
- Sustainability news.
- Business stories.
- Environmental campaigns.
- Educational resources.

Support English and Khmer content.

# 4. USER ROLES AND PERMISSIONS

Implement RBAC.

Roles:

1. Guest
   - Browse public content.
   - Search businesses.
   - View maps.

2. Registered User
   - Save favorite businesses.
   - Report incorrect information.
   - Submit suggestions.
   - Manage personal profile.

3. Business Owner
   - Manage their businesses.
   - Manage photos and services.
   - Update locations.
   - View statistics.
   - Submit changes for review.

4. Moderator
   - Review submissions.
   - Approve or reject changes.
   - Moderate reports.

5. Administrator
   - Manage businesses.
   - Manage users.
   - Manage categories.
   - Manage articles.
   - Manage locations.
   - View analytics.

6. Super Administrator
   - Full system configuration.
   - Manage administrators.
   - Manage roles and permissions.
   - View audit logs.
   - Configure platform settings.

All sensitive operations must be authorized by the backend, not just hidden in the frontend.

# 5. ADMIN DASHBOARD

Build a professional administration dashboard.

Overview:
- Total businesses.
- Verified businesses.
- Pending businesses.
- Rejected submissions.
- Total users.
- Businesses by category.
- Businesses by province.
- Recently registered businesses.
- Recently updated businesses.
- User activity.
- Reports requiring review.

Management modules:
- Business management.
- Business verification.
- User management.
- Role and permission management.
- Category management.
- Province and district management.
- Service management.
- Content management.
- Media management.
- Reports and complaints.
- Environmental calculator management.
- Platform configuration.
- Audit logs.

Provide advanced search, filters, pagination, export to CSV and Excel, and analytics charts.

# 6. MOBILE APPLICATION

Build Android and iOS applications using React Native and Expo.

The mobile app should share the same backend API as the web application.

Main features:

- User registration and login.
- Browse business directories.
- Search and filter.
- Explore businesses on a map.
- Get directions.
- View business details.
- Save favorites.
- Submit new businesses.
- Report incorrect information.
- Upload business photos.
- View environmental tips.
- Use environmental calculators.
- Receive notifications.

Mobile UX:
- Bottom navigation.
- Clean and intuitive interface.
- Fast loading.
- Responsive layouts.
- GPS integration.
- Camera integration.
- Push notifications.
- Proper loading and error states.

Do not duplicate backend business logic in the mobile application.

# 7. DATABASE DESIGN

Design a normalized PostgreSQL database.

Potential entities:

- users
- roles
- permissions
- user_roles
- businesses
- business_categories
- categories
- business_services
- services
- business_images
- business_locations
- provinces
- districts
- business_opening_hours
- business_materials
- recyclable_materials
- business_verifications
- business_submissions
- business_reports
- favorites
- articles
- article_categories
- translations
- notifications
- environmental_calculators
- calculator_results
- audit_logs
- media_files

Review and improve this proposed structure before implementation.

Requirements:
- Proper primary keys.
- Foreign keys.
- Unique constraints.
- Indexes.
- Timestamps.
- Soft deletion where appropriate.
- Database migrations.
- Seed data.
- Data validation.
- Transaction management.

Use appropriate PostgreSQL spatial capabilities if geographical queries require them.

Provide:
1. ER diagram.
2. Database schema.
3. Relationship explanation.
4. Prisma models.
5. Migration scripts.
6. Seed scripts.

# 8. API ARCHITECTURE

Create versioned REST APIs.

Example:

/api/v1/auth
/api/v1/users
/api/v1/businesses
/api/v1/categories
/api/v1/services
/api/v1/locations
/api/v1/provinces
/api/v1/districts
/api/v1/recyclers
/api/v1/repair-shops
/api/v1/favorites
/api/v1/reports
/api/v1/articles
/api/v1/calculators
/api/v1/admin
/api/v1/notifications

Requirements:
- Consistent response structure.
- Request validation.
- Authentication.
- Authorization.
- Pagination.
- Filtering.
- Sorting.
- Error handling.
- Rate limiting.
- API documentation.
- Logging.

# 9. SECURITY

Implement:
- Password hashing.
- JWT access and refresh tokens.
- Secure token rotation.
- Role-Based Access Control.
- Input validation.
- SQL injection protection.
- XSS protection.
- CSRF protection where applicable.
- Secure file uploads.
- File type and size validation.
- API rate limiting.
- Audit logs.
- Backup and recovery.
- Environment variable management.
- Secure CORS configuration.

Never expose sensitive environment variables or secrets in frontend code.

# 10. COPYRIGHT AND INTELLECTUAL PROPERTY

This is a business acquisition and redevelopment project.

Implement a copyright and ownership policy:

- Retain the original owner's required copyright attribution.
- Respect all transferred and licensed intellectual property.
- Preserve original content credits and author information where required.
- Maintain content source and attribution metadata.
- Identify third-party assets requiring permission.
- Keep a record of content migration.
- Separate original business intellectual property from newly developed software.
- Include configurable copyright information in the website footer.

Do not remove or change ownership information without documented authorization.

Create an IP and content migration checklist for administrator review.

# 11. UI/UX DESIGN REQUIREMENTS

Design a high-quality professional environmental platform.

Design direction:
- Modern environmental identity.
- Natural green color palette.
- White and light neutral backgrounds.
- Clean typography.
- Professional cards.
- High-quality environmental photography.
- Beautiful interactive maps.
- Clear navigation.
- Consistent spacing.
- Responsive design.

Avoid:
- Generic AI-generated dashboard layouts.
- Excessive gradients.
- Unnecessary animations.
- Overcrowded pages.
- Too many colors.
- Inconsistent components.

Create a complete design system:
- Colors.
- Typography.
- Spacing.
- Buttons.
- Forms.
- Cards.
- Navigation.
- Modals.
- Tables.
- Badges.
- Alerts.

The public website must prioritize discoverability and SEO. The administration interface must prioritize productivity.

Support English and Khmer with proper Unicode fonts and text rendering.

# 12. SEO AND PERFORMANCE

Implement:
- Server-side rendering where appropriate.
- Metadata.
- Sitemap.
- Robots.txt.
- Canonical URLs.
- Structured data.
- Open Graph.
- Image optimization.
- Lazy loading.
- Caching.
- Redis.
- Database indexing.
- CDN.
- Performance monitoring.

Business profile pages should be independently indexable by search engines.

# 13. DEVELOPMENT STRUCTURE

Use a maintainable monorepo architecture.

Suggested:

eco-business-platform/
  apps/
    web/
    api/
    mobile/
  packages/
    shared-types/
    validation/
    api-client/
    config/
    ui/
  infrastructure/
    docker/
    nginx/
  docs/
    architecture/
    database/
    api/
    deployment/
    copyright/
  docker-compose.yml
  README.md

Share appropriate TypeScript types and validation schemas between applications.

Do not force sharing of UI components where the web and mobile platforms require different implementations.

# 14. TESTING AND QUALITY ASSURANCE

Implement:
- Unit tests.
- API integration tests.
- End-to-end web tests.
- Mobile tests.
- Authentication tests.
- Permission tests.
- Database tests.
- Performance tests.
- Security checks.

Use appropriate tools such as Jest, Supertest, Playwright, and React Native testing libraries.

# 15. DEVELOPMENT PHASES

Do not try to implement everything in one step.

Work in the following phases:

Phase 1: Discovery and requirements
- Analyze the existing website.
- Document all existing pages and functionality.
- Identify business requirements.
- Identify content and intellectual property ownership.
- Create a feature specification.

Phase 2: System architecture
- Architecture diagram.
- Database ERD.
- API specification.
- Security architecture.
- Monorepo structure.
- Infrastructure plan.

Phase 3: UI/UX
- Design system.
- Homepage.
- Directory.
- Business details.
- Maps.
- Admin dashboard.
- Mobile wireframes.

Phase 4: Backend
- PostgreSQL.
- Prisma.
- Redis.
- Authentication.
- RBAC.
- APIs.
- Business management.

Phase 5: Web application
- Public website.
- Search and filters.
- Maps.
- Business profiles.
- Registration.
- Admin dashboard.

Phase 6: Mobile application
- Android.
- iOS.
- API integration.
- GPS.
- Camera.
- Notifications.

Phase 7: Migration
- Review authorized legacy data.
- Import approved business records.
- Preserve attribution and ownership metadata.
- Validate migrated data.

Phase 8: Testing and security
- Full testing.
- Performance.
- Security.
- User acceptance testing.

Phase 9: Deployment
- Docker.
- Production environment.
- Domain and HTTPS.
- Backups.
- Monitoring.
- CI/CD.

# 16. EXPECTED DELIVERABLES

Produce:

1. Complete project requirements document.
2. System architecture diagram.
3. Database ER diagram.
4. PostgreSQL database.
5. Complete backend API.
6. Next.js web application.
7. Admin dashboard.
8. React Native mobile application.
9. API documentation.
10. Docker configuration.
11. Deployment documentation.
12. Testing documentation.
13. Copyright and content migration checklist.
14. User and administrator guides.

# 17. IMPORTANT DEVELOPMENT RULES

- Build production-quality code.
- Follow clean architecture principles.
- Use TypeScript throughout the JavaScript ecosystem.
- Avoid duplicated code.
- Use reusable components.
- Follow REST API best practices.
- Never hardcode production credentials.
- Use environment variables.
- Implement real database operations.
- Do not use fake data in production.
- Use seed data only for development and demonstration.
- Handle loading, empty, error, and success states.
- Ensure all buttons and features work.
- Maintain documentation as the project evolves.

Start by analyzing the existing website and producing a comprehensive requirements and feature specification.

Do not begin coding until the requirements, ownership constraints, system architecture, database design, and UI/UX plan have been reviewed and approved.

After each phase, provide a progress report, completed tasks, outstanding issues, and the next implementation plan.

# 18. SETUP GUIDE: VISITOR NUMBERS (GOOGLE ANALYTICS)

This connects Google Analytics so that **Admin → Overview → Visitors** shows how many people use the website and the Android app. Until it is set up, the page says "Google Analytics is not connected yet" and nothing is sent to Google.

Do Parts A to D for the website. Part E, the Android app, is optional and can be done later.

**You need:** a Google account, access to the server, and (for Part E) the Expo account `radypltv`.

You will collect three values:

| Setting in `.env` | What it looks like | Found in |
|---|---|---|
| `NEXT_PUBLIC_GA_ID` | `G-XXXXXXXXXX` | Part A |
| `GA_PROPERTY_ID` | numbers only, e.g. `123456789` | Part A |
| `GA_SERVICE_ACCOUNT_KEY_BASE64` | one very long line of text (**secret**) | Part B |

## Part A. Create the Google Analytics property

1. Open <https://analytics.google.com> and sign in.
2. Click **Admin** (gear icon) → **Create** → **Property**. Name it `Eco Business Cambodia` and choose the Cambodia time zone.
3. When asked for a platform, choose **Web**. Enter the website address and create the stream.
4. Copy the **Measurement ID** (starts with `G-`). This is `NEXT_PUBLIC_GA_ID`.
5. On the same page, click the gear icon next to **Enhanced measurement**. Under **Page views**, open **Show advanced settings** and turn off **Page changes based on browser history events**. Otherwise page views are counted twice.
6. Go to **Admin → Property details** and copy the **Property ID** (numbers only). This is `GA_PROPERTY_ID`.

## Part B. Create the key that lets our API read the numbers

1. Open <https://console.cloud.google.com> and create a project, or choose an existing one.
2. Search for **Google Analytics Data API**, open it and click **Enable**.
3. Go to **IAM & Admin → Service accounts → Create service account**. Name it `analytics-reader`. It does not need any roles.
4. Copy the service account's email address (it ends with `.iam.gserviceaccount.com`).
5. Open the service account → **Keys** → **Add key** → **Create new key** → **JSON**. A file downloads. Keep it **outside** the project folder.
6. Go back to Google Analytics → **Admin → Property access management** → **+** → **Add users**. Paste the email from step 4 and choose the **Viewer** role.
7. Convert the file to one line. In PowerShell, change the path to your file and run:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\key.json")) | Set-Clipboard
   ```

   The value is now on your clipboard. This is `GA_SERVICE_ACCOUNT_KEY_BASE64`.

> **Keep the key secret.** Never commit it to Git, email it or paste it into a chat. If it leaks, delete it in Google Cloud and create a new one.

## Part C. Test on your own computer

1. Open `.env` in the project folder and add these lines with your values (no spaces around `=`):

   ```bash
   GA_PROPERTY_ID=123456789
   GA_SERVICE_ACCOUNT_KEY_BASE64=paste-the-long-line-here
   ```

2. Stop the app (`Ctrl+C`) and start it again with `pnpm dev`.
3. Log in as an administrator and open <http://localhost:3000/en/admin>. The **Visitors** section should show numbers. Zeros are normal before the website is sending data.

Your own visits to `localhost` are not counted.

## Part D. Turn it on for the live website

1. On the server, open `.env` in the project folder and add all three lines:

   ```bash
   NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX
   GA_PROPERTY_ID=123456789
   GA_SERVICE_ACCOUNT_KEY_BASE64=paste-the-long-line-here
   ```

2. Rebuild and restart. The rebuild is required because the `G-` value is built into the website:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile app up -d --build
   ```

3. Open the live website in a browser without an ad blocker and visit two or three public pages.
4. Wait about 5 minutes, then open **Admin → Overview**. **Active now** should be at least 1. Daily numbers can take 24 to 48 hours to settle.

## Part E. Count Android app visitors (optional)

1. Open <https://console.firebase.google.com> and add Firebase to the **same** Google Cloud project as in Part B.
2. Go to **Project settings → Integrations → Google Analytics** and link the **existing** property from Part A. With a different property, app visitors will not appear in our Overview.
3. Go to **Project settings → General → Add app → Android**. Enter the package name `com.ecobusinesscambodia.app`.
4. Download `google-services.json` and put it in the `apps/mobile` folder. Git ignores this file.
5. Upload the file to Expo and build a new app:

   ```bash
   cd apps/mobile
   npx eas-cli@latest login
   npx eas-cli@latest env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment preview --environment production --visibility secret
   npx eas-cli@latest build --platform android --profile preview
   ```

6. Install the new build on a phone and open a few screens. Once app data arrives, the Overview shows a **Website and app** chart.

Only people who install the new build are counted. The iPhone app is not counted yet.

## If something does not work

| What you see | What to do |
|---|---|
| "Google Analytics is not connected yet" | `GA_PROPERTY_ID` or `GA_SERVICE_ACCOUNT_KEY_BASE64` is empty, or the API was not restarted. |
| "Visitor numbers could not be loaded" | Look for `Google Analytics:` in the API log. Error 403 usually means Part B step 2 or step 6 was missed. |
| "must be the numeric property ID" in the API log | You used the `G-` value for `GA_PROPERTY_ID`. Use the number from Part A step 6. |
| "is not a base64-encoded service account JSON key" in the API log | Repeat Part B step 7 and paste the whole line. |
| Numbers load but always stay at 0 | Check that `NEXT_PUBLIC_GA_ID` is set on the server and that you rebuilt with `--build`. Turn off your ad blocker when testing. |

To read the API log on the server:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile app logs api --tail 100
```

**Privacy:** Google Analytics uses cookies. Mention it in the website's privacy information, and ask visitors for consent where the law requires it (for example in the EU).

More technical details: [docs/deployment/google-analytics.md](docs/deployment/google-analytics.md).
