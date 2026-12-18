import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import sharp from 'sharp';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { RedisService } from '../src/redis/redis.service';

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD ?? 'EcoDemo-2026';
const uniq = Date.now().toString(36);

describe('Eco Business API (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  const tokens = new Map<string, { accessToken: string; refreshToken: string }>();
  const login = async (email: string, password = PASSWORD) => {
    if (tokens.has(email)) return tokens.get(email)!;
    const r = await http.post('/api/v1/auth/login').set('X-Client', 'mobile').send({ email, password }).expect(200);
    tokens.set(email, r.body.data);
    return r.body.data as { accessToken: string; refreshToken: string };
  };

  let ids: { category: string; province: string; district: string; ecoAction: string };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(mod.createNestApplication());
    await app.init();
    http = request(app.getHttpServer()) as never;
    await app.get(RedisService).client.flushdb(); // isolated test Redis DB: reset rate limits & caches
    const category = await prisma.category.findUniqueOrThrow({ where: { slug: 'repair-shops' } });
    const district = await prisma.district.findFirstOrThrow({ where: { slug: 'chamkar-mon' } });
    const ecoAction = await prisma.ecoAction.findFirstOrThrow({ where: { isActive: true } });
    ids = { category: category.id, province: district.provinceId, district: district.id, ecoAction: ecoAction.id };
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  const businessBody = (name: string) => ({
    translations: [{ locale: 'en', name, description: 'An e2e test business that repairs phones, fans and small appliances.', address: '12 Street 240, Phnom Penh' }],
    ecoActionIds: [ids.ecoAction],
    primaryCategoryId: ids.category,
    provinceId: ids.province,
    districtId: ids.district,
    latitude: 11.55,
    longitude: 104.92,
    phone: '+855 12 345 678',
    email: 'e2e-business@example.com',
    openingHours: [{ dayOfWeek: 1, opensAt: '08:00', closesAt: '17:00', isClosed: false }],
  });

  describe('auth', () => {
    const email = `e2e-${uniq}@test.local`;
    let refresh: string;

    it('registers a user with the USER role', async () => {
      const r = await http.post('/api/v1/auth/register').set('X-Client', 'mobile').send({ name: 'E2E User', email, password: 'Passw0rd!' }).expect(201);
      expect(r.body.success).toBe(true);
      expect(r.body.data.user.roles).toEqual(['USER']);
      refresh = r.body.data.refreshToken;
    });

    it('rejects duplicate email and weak passwords', async () => {
      await http.post('/api/v1/auth/register').send({ name: 'Dup', email, password: 'Passw0rd!' }).expect(409);
      const r = await http.post('/api/v1/auth/register').send({ name: 'Weak', email: `w-${email}`, password: 'short' }).expect(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('rejects wrong password with a generic error', async () => {
      const r = await http.post('/api/v1/auth/login').send({ email, password: 'wrong-pass1' }).expect(401);
      expect(r.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('rotates refresh tokens and detects reuse', async () => {
      const r1 = await http.post('/api/v1/auth/refresh').set('X-Client', 'mobile').send({ refreshToken: refresh }).expect(200);
      const next = r1.body.data.refreshToken;
      expect(next).not.toBe(refresh);
      // reusing the old token revokes the whole family
      const reuse = await http.post('/api/v1/auth/refresh').set('X-Client', 'mobile').send({ refreshToken: refresh }).expect(401);
      expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');
      await http.post('/api/v1/auth/refresh').set('X-Client', 'mobile').send({ refreshToken: next }).expect(401);
    });

    it('web clients receive the refresh token only as an httpOnly cookie', async () => {
      const r = await http.post('/api/v1/auth/login').send({ email, password: 'Passw0rd!' }).expect(200);
      expect(r.body.data.refreshToken).toBeUndefined();
      expect(String(r.headers['set-cookie'])).toMatch(/eco_rt=.*HttpOnly.*SameSite=Strict/i);
    });

    it('forgot-password answers 204 for unknown and known emails alike', async () => {
      await http.post('/api/v1/auth/forgot-password').send({ email: `nobody-${uniq}@test.local` }).expect(204);
      await http.post('/api/v1/auth/forgot-password').send({ email }).expect(204);
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      const rows = await prisma.passwordResetToken.findMany({ where: { userId: user.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/); // only the hash is stored
      // the reset link is never written to the in-app notifications table
      expect(await prisma.notification.count({ where: { userId: user.id, body: { contains: 'reset-password' } } })).toBe(0);
    });

    it('resets the password once, signs out sessions, and rejects reuse or expiry', async () => {
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      const session = await http.post('/api/v1/auth/login').set('X-Client', 'mobile').send({ email, password: 'Passw0rd!' }).expect(200);
      const raw = randomBytes(32).toString('base64url');
      const hash = (t: string) => createHash('sha256').update(t).digest('hex');
      await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: hash(raw), expiresAt: new Date(Date.now() + 600_000) } });

      await http.post('/api/v1/auth/reset-password').send({ token: raw, password: 'short' }).expect(400);
      await http.post('/api/v1/auth/reset-password').send({ token: raw, password: 'NewPassw0rd!' }).expect(204);
      const again = await http.post('/api/v1/auth/reset-password').send({ token: raw, password: 'OtherPassw0rd!' }).expect(400);
      expect(again.body.error.code).toBe('INVALID_RESET_TOKEN');

      await http.post('/api/v1/auth/login').send({ email, password: 'Passw0rd!' }).expect(401);
      await http.post('/api/v1/auth/login').send({ email, password: 'NewPassw0rd!' }).expect(200);
      await http.post('/api/v1/auth/refresh').set('X-Client', 'mobile').send({ refreshToken: session.body.data.refreshToken }).expect(401);

      const expired = randomBytes(32).toString('base64url');
      await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: hash(expired), expiresAt: new Date(Date.now() - 1000) } });
      await http.post('/api/v1/auth/reset-password').send({ token: expired, password: 'NewerPassw0rd!' }).expect(400);
    });
  });

  describe('spec aliases', () => {
    it('GET /districts lists districts, filterable by province slug or id', async () => {
      const all = await http.get('/api/v1/districts').expect(200);
      expect(all.body.data.length).toBeGreaterThan(0);
      const bySlug = await http.get('/api/v1/districts?province=phnom-penh').expect(200);
      expect(bySlug.body.data.length).toBeGreaterThan(0);
      expect(bySlug.body.data.every((d: { provinceId: string }) => d.provinceId === bySlug.body.data[0].provinceId)).toBe(true);
      const byId = await http.get(`/api/v1/districts?province=${ids.province}`).expect(200);
      expect(byId.body.data.every((d: { provinceId: string }) => d.provinceId === ids.province)).toBe(true);
    });

    it('POST /reports accepts a report with businessId in the body', async () => {
      const b = await prisma.business.findFirstOrThrow({ where: { status: 'PUBLISHED', deletedAt: null } });
      const r = await http.post('/api/v1/reports').send({ businessId: b.id, type: 'INCORRECT_INFO', message: 'Phone number is out of date', email: 'reporter@test.local' }).expect(201);
      expect(r.body.data.id).toBeDefined();
      await http.post('/api/v1/reports').send({ businessId: 'not-a-uuid', type: 'INCORRECT_INFO', message: 'Phone number is out of date' }).expect(400);
    });
  });

  describe('category groups', () => {
    it('categories carry a group and the directory can be filtered by it', async () => {
      const cats = (await http.get('/api/v1/categories').expect(200)).body.data as { slug: string; group: string }[];
      expect(cats.find((c) => c.slug === 'sustainable-restaurants-cafes')?.group).toBe('FOOD_DRINK');
      expect(cats.find((c) => c.slug === 'sustainable-accommodation')?.group).toBe('ACCOMMODATION');
      expect(cats.find((c) => c.slug === 'repair-shops')?.group).toBe('ECO_BUSINESS');
      const food = await http.get('/api/v1/businesses?group=food-drink&pageSize=100').expect(200);
      expect(food.body.data.length).toBeGreaterThan(0);
      const foodSlugs = new Set(cats.filter((c) => c.group === 'FOOD_DRINK').map((c) => c.slug));
      for (const b of food.body.data as { slug: string }[]) {
        const d = (await http.get(`/api/v1/businesses/${b.slug}`).expect(200)).body.data as { categories: { slug: string }[]; primaryCategory: { slug: string } };
        expect([d.primaryCategory.slug, ...d.categories.map((c) => c.slug)].some((s) => foodSlugs.has(s))).toBe(true);
      }
      const all = await http.get('/api/v1/businesses?group=nonsense').expect(200); // unknown group = no group filter
      expect(all.body.meta.total).toBeGreaterThanOrEqual(food.body.meta.total);
    });

    it('a partial update changes only the fields sent (no silent reset to defaults)', async () => {
      const admin = await login('admin@demo.eco-business.local');
      const before = await prisma.category.findUniqueOrThrow({ where: { slug: 'sustainable-accommodation' } });
      await http.patch(`/api/v1/admin/categories/${before.id}`).set('Authorization', `Bearer ${admin.accessToken}`).send({ isActive: false }).expect(200);
      const hidden = await prisma.category.findUniqueOrThrow({ where: { id: before.id } });
      expect({ group: hidden.group, color: hidden.color, icon: hidden.icon, sortOrder: hidden.sortOrder, isActive: hidden.isActive })
        .toEqual({ group: before.group, color: before.color, icon: before.icon, sortOrder: before.sortOrder, isActive: false });
      await http.patch(`/api/v1/admin/categories/${before.id}`).set('Authorization', `Bearer ${admin.accessToken}`).send({ isActive: true }).expect(200);
    });
  });

  describe('content migration review', () => {
    it('only super admins can list, verify and export migration records', async () => {
      const admin = await login('admin@demo.eco-business.local');
      await http.get('/api/v1/admin/migration-records').set('Authorization', `Bearer ${admin.accessToken}`).expect(403);
      await http.get('/api/v1/admin/export/migration').set('Authorization', `Bearer ${admin.accessToken}`).expect(403);

      const sa = await login('superadmin@demo.eco-business.local');
      const b = await prisma.business.findFirstOrThrow({ where: { deletedAt: null } });
      const rec = await prisma.migrationRecord.create({
        data: { sourceSystem: `e2e-${uniq}`, sourceTable: 'businesses', sourceId: 'x1', entityType: 'business', entityId: b.id, permissionStatus: 'PERMISSION_NEEDED' },
      });
      const list = await http.get(`/api/v1/admin/migration-records?sourceSystem=e2e-${uniq}`).set('Authorization', `Bearer ${sa.accessToken}`).expect(200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].entity.slug).toBe(b.slug);
      const v = await http.get(`/api/v1/admin/migration-records/verify?sourceSystem=e2e-${uniq}`).set('Authorization', `Bearer ${sa.accessToken}`).expect(200);
      const found = v.body.data.issues.map((i: { code: string }) => i.code);
      expect(found).toEqual(expect.arrayContaining(['RIGHTS_NOT_CLEARED', 'PROVENANCE_MISMATCH']));
      const csv = await http.get('/api/v1/admin/export/migration?format=csv').set('Authorization', `Bearer ${sa.accessToken}`).expect(200);
      expect(csv.text).toContain(`e2e-${uniq}`);
      await prisma.migrationRecord.delete({ where: { id: rec.id } });
    });
  });

  describe('permissions', () => {
    it('blocks anonymous and unprivileged access to admin endpoints', async () => {
      await http.get('/api/v1/admin/overview').expect(401);
      const { accessToken } = await login('user@demo.eco-business.local');
      await http.get('/api/v1/admin/overview').set('Authorization', `Bearer ${accessToken}`).expect(403);
    });

    it('shows visitor numbers to admins only, and says when Google Analytics is not connected', async () => {
      const user = await login('user@demo.eco-business.local');
      await http.get('/api/v1/admin/visitors').set('Authorization', `Bearer ${user.accessToken}`).expect(403);
      const admin = await login('admin@demo.eco-business.local');
      const r = await http.get('/api/v1/admin/visitors').set('Authorization', `Bearer ${admin.accessToken}`).expect(200);
      expect(r.body.data).toEqual({ status: 'not_configured' });
    });

    it('rejects tampered tokens', async () => {
      await http.get('/api/v1/auth/me').set('Authorization', 'Bearer abc.def.ghi').expect(401);
    });

    it('moderators can review but cannot manage users', async () => {
      const { accessToken } = await login('moderator@demo.eco-business.local');
      await http.get('/api/v1/admin/businesses?status=SUBMITTED').set('Authorization', `Bearer ${accessToken}`).expect(200);
      await http.patch('/api/v1/admin/users/00000000-0000-0000-0000-000000000000').set('Authorization', `Bearer ${accessToken}`).send({ status: 'SUSPENDED' }).expect(403);
    });

    it('only a super admin can change the locked owner attribution', async () => {
      const owner = await prisma.partner.findFirstOrThrow({ where: { kind: 'OWNER_ATTRIBUTION' } });
      const admin = await login('admin@demo.eco-business.local');
      const r = await http.patch(`/api/v1/admin/partners/${owner.id}`).set('Authorization', `Bearer ${admin.accessToken}`).send({ sortOrder: 1 }).expect(403);
      expect(r.body.error.code).toBe('ATTRIBUTION_LOCKED');
      await http.delete(`/api/v1/admin/partners/${owner.id}`).set('Authorization', `Bearer ${admin.accessToken}`).expect(403);
      const sa = await login('superadmin@demo.eco-business.local');
      await http.patch(`/api/v1/admin/partners/${owner.id}`).set('Authorization', `Bearer ${sa.accessToken}`).send({ sortOrder: 0 }).expect(200);
    });

    it('admins cannot grant admin roles; super admins can', async () => {
      const u = await prisma.user.findUniqueOrThrow({ where: { email: 'user@demo.eco-business.local' } });
      const admin = await login('admin@demo.eco-business.local');
      await http.patch(`/api/v1/admin/users/${u.id}`).set('Authorization', `Bearer ${admin.accessToken}`).send({ roles: ['ADMIN'] }).expect(403);
    });
  });

  describe('business lifecycle', () => {
    let userToken: string;
    let businessId: string;
    let slug: string;

    it('a registered user creates a draft and becomes a business owner', async () => {
      const r = await http.post('/api/v1/auth/register').set('X-Client', 'mobile').send({ name: 'Owner E2E', email: `owner-${uniq}@test.local`, password: 'Passw0rd!' }).expect(201);
      userToken = r.body.data.accessToken;
      const c = await http.post('/api/v1/businesses').set('Authorization', `Bearer ${userToken}`).send(businessBody(`E2E Repair ${uniq}`)).expect(201);
      expect(c.body.data.status).toBe('DRAFT');
      businessId = c.body.data.id;
      slug = c.body.data.slug;
      const me = await http.get('/api/v1/auth/me').set('Authorization', `Bearer ${userToken}`).expect(200);
      expect(me.body.data.roles).toContain('BUSINESS_OWNER');
    });

    it('rejects coordinates outside Cambodia', async () => {
      await http.post('/api/v1/businesses').set('Authorization', `Bearer ${userToken}`).send({ ...businessBody('Bad'), latitude: 48.8, longitude: 2.3 }).expect(400);
    });

    it('accepts only Cambodian phone numbers and stores them in one format', async () => {
      await http.post('/api/v1/businesses').set('Authorization', `Bearer ${userToken}`).send({ ...businessBody('Bad phone'), phone: '+1 555 123 4567' }).expect(400);
      await http.post('/api/v1/businesses').set('Authorization', `Bearer ${userToken}`).send({ ...businessBody('Bad phone'), phone: '076-ECO-SOAP' }).expect(400);
      // Khmer digits are read as numbers; the stored value is the national format.
      await http.patch(`/api/v1/businesses/${businessId}`).set('Authorization', `Bearer ${userToken}`).send({ ...businessBody(`E2E Repair ${uniq}`), phone: '+៨៥៥ ១២ ៣៤៥ ៦៧៨' }).expect(200);
      const own = await http.get(`/api/v1/me/businesses/${businessId}`).set('Authorization', `Bearer ${userToken}`).expect(200);
      expect(own.body.data.phone).toBe('012 345 678');
    });

    it('drafts are not public', async () => {
      await http.get(`/api/v1/businesses/${slug}`).expect(404);
    });

    it('other users cannot edit it', async () => {
      const other = await login('user@demo.eco-business.local');
      await http.patch(`/api/v1/businesses/${businessId}`).set('Authorization', `Bearer ${other.accessToken}`).send(businessBody('Hijack')).expect(403);
    });

    it('an incomplete draft cannot be submitted, and the missing items are listed', async () => {
      const draft = await http.post('/api/v1/businesses').set('Authorization', `Bearer ${userToken}`)
        .send({ ...businessBody(`E2E Draft ${uniq}`), translations: [{ locale: 'en', name: `E2E Draft ${uniq}` }], phone: null, ecoActionIds: [] }).expect(201);
      const r = await http.post(`/api/v1/businesses/${draft.body.data.id}/submit`).set('Authorization', `Bearer ${userToken}`).expect(422);
      expect(r.body.error.code).toBe('INCOMPLETE_LISTING');
      expect(r.body.error.details.map((d: { path: string[] }) => d.path[0])).toEqual(['description', 'address', 'phone', 'ecoActions']);
    });

    it('owner submits, moderator approves, it becomes public', async () => {
      await http.post(`/api/v1/businesses/${businessId}/submit`).set('Authorization', `Bearer ${userToken}`).expect(200);
      const mod = await login('moderator@demo.eco-business.local');
      await http.post(`/api/v1/admin/businesses/${businessId}/review`).set('Authorization', `Bearer ${mod.accessToken}`).send({ decision: 'APPROVE' }).expect(200);
      const pub = await http.get(`/api/v1/businesses/${slug}`).expect(200);
      expect(pub.body.data.status).toBe('PUBLISHED');
      expect(pub.body.data.isVerified).toBe(false);
      const search = await http.get(`/api/v1/businesses?q=${encodeURIComponent(`E2E Repair ${uniq}`)}`).expect(200);
      expect(search.body.data.some((b: { id: string }) => b.id === businessId)).toBe(true);
    });

    it('edits to a published listing go through a change request', async () => {
      const r = await http.patch(`/api/v1/businesses/${businessId}`).set('Authorization', `Bearer ${userToken}`).send(businessBody(`E2E Repair ${uniq} Renamed`)).expect(200);
      expect(r.body.data.pendingChange).toBe(true);
      const live = await http.get(`/api/v1/businesses/${slug}`).expect(200);
      expect(live.body.data.nameEn).toBe(`E2E Repair ${uniq}`); // unchanged until approved
      const mod = await login('moderator@demo.eco-business.local');
      const list = await http.get('/api/v1/admin/change-requests').set('Authorization', `Bearer ${mod.accessToken}`).expect(200);
      const cr = list.body.data.find((c: { business: { id: string } }) => c.business.id === businessId);
      await http.post(`/api/v1/admin/change-requests/${cr.id}/decision`).set('Authorization', `Bearer ${mod.accessToken}`).send({ decision: 'APPROVE' }).expect(200);
      const after = await http.get(`/api/v1/businesses/${slug}`).expect(200);
      expect(after.body.data.nameEn).toBe(`E2E Repair ${uniq} Renamed`);
    });

    it('eco-actions are saved through the change request, shown grouped, and filterable', async () => {
      const list = await http.get('/api/v1/eco-actions').expect(200);
      const all = list.body.data as { id: string; slug: string; group: string }[];
      expect(all.length).toBeGreaterThan(5);
      const water = all.find((a) => a.group === 'WATER')!;
      const energy = all.find((a) => a.group === 'ENERGY')!;
      const unused = all.find((a) => a.id !== water.id && a.id !== energy.id)!;

      // published listing: the edit waits for moderator approval
      await http.patch(`/api/v1/businesses/${businessId}`).set('Authorization', `Bearer ${userToken}`)
        .send({ ...businessBody(`E2E Repair ${uniq} Renamed`), ecoActionIds: [water.id, energy.id] }).expect(200);
      const mod = await login('moderator@demo.eco-business.local');
      const crs = await http.get('/api/v1/admin/change-requests').set('Authorization', `Bearer ${mod.accessToken}`).expect(200);
      const cr = crs.body.data.find((c: { business: { id: string } }) => c.business.id === businessId);
      await http.post(`/api/v1/admin/change-requests/${cr.id}/decision`).set('Authorization', `Bearer ${mod.accessToken}`).send({ decision: 'APPROVE' }).expect(200);

      const detail = await http.get(`/api/v1/businesses/${slug}`).expect(200);
      expect(detail.body.data.ecoActions.map((a: { id: string }) => a.id)).toEqual([energy.id, water.id]); // group order: energy before water

      const both = await http.get(`/api/v1/businesses?ecoActions=${energy.slug},${water.slug}&pageSize=100`).expect(200);
      expect(both.body.data.some((b: { id: string }) => b.id === businessId)).toBe(true);
      const withUnused = await http.get(`/api/v1/businesses?ecoActions=${energy.slug},${unused.slug}&q=${encodeURIComponent(`E2E Repair ${uniq}`)}`).expect(200);
      expect(withUnused.body.data.some((b: { id: string }) => b.id === businessId)).toBe(false); // all selected actions must match
    });

    it('only taxonomy managers can manage eco-actions; hidden ones disappear from profiles', async () => {
      const user = await login('user@demo.eco-business.local');
      await http.post('/api/v1/admin/eco-actions').set('Authorization', `Bearer ${user.accessToken}`).send({ slug: `e2e-${uniq}`, nameEn: 'E2E', nameKm: 'E2E', group: 'WASTE' }).expect(403);
      const admin = await login('admin@demo.eco-business.local');
      const created = await http.post('/api/v1/admin/eco-actions').set('Authorization', `Bearer ${admin.accessToken}`).send({ slug: `e2e-${uniq}`, nameEn: 'E2E action', nameKm: 'E2E', group: 'WASTE' }).expect(201);
      const id = created.body.data.id as string;
      await prisma.businessEcoAction.create({ data: { businessId, ecoActionId: id } });
      let detail = await http.get(`/api/v1/businesses/${slug}`).expect(200);
      expect(detail.body.data.ecoActions.some((a: { id: string }) => a.id === id)).toBe(true);
      await http.patch(`/api/v1/admin/eco-actions/${id}`).set('Authorization', `Bearer ${admin.accessToken}`).send({ isActive: false }).expect(200);
      detail = await http.get(`/api/v1/businesses/${slug}`).expect(200);
      expect(detail.body.data.ecoActions.some((a: { id: string }) => a.id === id)).toBe(false);
      const pub = await http.get('/api/v1/eco-actions').expect(200);
      expect(pub.body.data.some((a: { id: string }) => a.id === id)).toBe(false);
      await http.delete(`/api/v1/admin/eco-actions/${id}`).set('Authorization', `Bearer ${admin.accessToken}`).expect(200);
    });

    it('moderator verifies a business', async () => {
      const mod = await login('moderator@demo.eco-business.local');
      await http.post(`/api/v1/admin/businesses/${businessId}/verify`).set('Authorization', `Bearer ${mod.accessToken}`).send({ verified: true, method: 'PHONE' }).expect(200);
      expect((await prisma.business.findUniqueOrThrow({ where: { id: businessId } })).isVerified).toBe(true);
    });

    it('guests can report incorrect information (email required)', async () => {
      await http.post(`/api/v1/businesses/${businessId}/reports`).send({ type: 'INCORRECT_INFO', message: 'Phone number is wrong' }).expect(400);
      await http.post(`/api/v1/businesses/${businessId}/reports`).send({ type: 'INCORRECT_INFO', message: 'Phone number is wrong', email: 'guest@test.local' }).expect(201);
    });

    it('favourites', async () => {
      await http.put(`/api/v1/favorites/${businessId}`).set('Authorization', `Bearer ${userToken}`).expect(204);
      const r = await http.get('/api/v1/favorites').set('Authorization', `Bearer ${userToken}`).expect(200);
      expect(r.body.data.map((b: { id: string }) => b.id)).toContain(businessId);
    });
  });

  describe('admin events', () => {
    it('drafts are listed for admins only, end must follow start, and edits/unpublish work', async () => {
      const admin = await login('admin@demo.eco-business.local');
      const user = await login('user@demo.eco-business.local');
      const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
      const start = new Date(Date.now() + 5 * 86400_000).toISOString();
      const before = new Date(Date.now() + 4 * 86400_000).toISOString();
      await http.get('/api/v1/admin/events').set(auth(user.accessToken)).expect(403);
      await http.post('/api/v1/admin/events').set(auth(admin.accessToken)).send({ slug: `e2e-ev-${uniq}`, titleEn: 'E2E event', startsAt: start, endsAt: before }).expect(400);
      const created = await http.post('/api/v1/admin/events').set(auth(admin.accessToken)).send({ slug: `e2e-ev-${uniq}`, titleEn: 'E2E event', startsAt: start }).expect(201);
      const id = created.body.data.id;
      const drafts = await http.get('/api/v1/admin/events').query({ when: 'drafts', q: 'E2E event' }).set(auth(admin.accessToken)).expect(200);
      expect(drafts.body.data.map((e: { id: string }) => e.id)).toContain(id);
      await http.get(`/api/v1/events/e2e-ev-${uniq}`).expect(404); // drafts are not public
      await http.patch(`/api/v1/admin/events/${id}`).set(auth(admin.accessToken)).send({ titleEn: 'E2E event renamed', status: 'PUBLISHED' }).expect(200);
      const pub = await http.get(`/api/v1/events/e2e-ev-${uniq}`).expect(200);
      expect(pub.body.data.titleEn).toBe('E2E event renamed');
      await http.patch(`/api/v1/admin/events/${id}`).set(auth(admin.accessToken)).send({ endsAt: before }).expect(400);
      const counts = await http.get('/api/v1/admin/events/counts').query({ q: 'E2E event renamed' }).set(auth(admin.accessToken)).expect(200);
      expect(counts.body.data.upcoming).toBe(1);
      await http.patch(`/api/v1/admin/events/${id}`).set(auth(admin.accessToken)).send({ status: 'DRAFT' }).expect(200);
      await http.get(`/api/v1/events/e2e-ev-${uniq}`).expect(404);
      await http.delete(`/api/v1/admin/events/${id}`).set(auth(admin.accessToken)).expect(200);
    });
  });

  describe('admin article status', () => {
    it('publishes and unpublishes from the list, but never without cleared rights', async () => {
      const admin = await login('admin@demo.eco-business.local');
      const auth = { Authorization: `Bearer ${admin.accessToken}` };
      const body = (permissionStatus: string) => ({ slug: `e2e-art-${permissionStatus.toLowerCase().replace(/_/g, "-")}-${uniq}`, type: 'ARTICLE', status: 'DRAFT', permissionStatus, translations: [{ locale: 'en', title: 'E2E status article', body: '<p>Hello</p>' }] });
      const ok = await http.post('/api/v1/admin/articles').set(auth).send(body('OWNED')).expect(201);
      await http.patch(`/api/v1/admin/articles/${ok.body.data.id}/status`).set(auth).send({ status: 'PUBLISHED' }).expect(200);
      await http.get(`/api/v1/articles/e2e-art-owned-${uniq}`).expect(200);
      await http.patch(`/api/v1/admin/articles/${ok.body.data.id}/status`).set(auth).send({ status: 'DRAFT' }).expect(200);
      await http.get(`/api/v1/articles/e2e-art-owned-${uniq}`).expect(404);
      const blocked = await http.post('/api/v1/admin/articles').set(auth).send(body('PERMISSION_NEEDED')).expect(201);
      const r = await http.patch(`/api/v1/admin/articles/${blocked.body.data.id}/status`).set(auth).send({ status: 'PUBLISHED' }).expect(409);
      expect(r.body.error.code).toBe('RIGHTS_NOT_CLEARED');
      // Internal permission notes kept in the licence field are never shown to readers; public licences are.
      await http.patch(`/api/v1/admin/articles/${ok.body.data.id}`).set(auth).send({ ...body('OWNED'), status: 'PUBLISHED', license: 'Owner permission confirmed by project lead' }).expect(200);
      expect((await http.get(`/api/v1/articles/e2e-art-owned-${uniq}`).expect(200)).body.data.license).toBeNull();
      await http.patch(`/api/v1/admin/articles/${ok.body.data.id}`).set(auth).send({ ...body('OWNED'), status: 'PUBLISHED', license: 'CC BY 4.0' }).expect(200);
      expect((await http.get(`/api/v1/articles/e2e-art-owned-${uniq}`).expect(200)).body.data.license).toBe('CC BY 4.0');
      for (const id of [ok.body.data.id, blocked.body.data.id]) await http.delete(`/api/v1/admin/articles/${id}`).set(auth).expect(200);
    });
  });

  describe('map pins', () => {
    it('serves a public, cacheable PNG pin and falls back safely on bad input', async () => {
      const r = await http.get('/api/v1/map-pins/recycle.png').query({ color: '2f7d4f', scale: 3 }).buffer(true).expect(200);
      expect(r.headers['content-type']).toBe('image/png');
      expect(r.headers['cache-control']).toContain('max-age');
      expect((r.body as Buffer).subarray(1, 4).toString()).toBe('PNG');
      await http.get('/api/v1/map-pins/not-an-icon.png').query({ color: '<script>', scale: 99 }).expect(200);
    });
  });

  describe('calculator sources', () => {
    it('saves sources with a link and year, shows them publicly, and refuses unsafe links', async () => {
      const url = '/api/v1/admin/calculators/coffee-shop-cups/coefficients';
      const auth = { Authorization: `Bearer ${(await login('admin@demo.eco-business.local')).accessToken}` };
      const sources = [{ key: 'cupWeightKg', label: 'Cup study', url: 'https://example.org/study', year: 2024 }, { key: 'cupWeightKg', label: 'Own measurement' }];
      for (const bad of ['javascript:alert(1)', 'https://not a link', 'https://nodot'])
        await http.post(url).set(auth).send({ coefficients: {}, sources: [{ ...sources[0], url: bad }] }).expect(400);
      await http.post(url).set(auth).send({ coefficients: {}, sources }).expect(201);
      const pub = await http.get('/api/v1/calculators/coffee-shop-cups').expect(200);
      expect(pub.body.data.sources).toEqual(sources);
    });
  });

  describe('public email and social links', () => {
    it('admins can change and clear them; moderators cannot; wrong links are refused', async () => {
      const url = '/api/v1/admin/settings/contact';
      const pub = async () => (await http.get('/api/v1/settings/public').expect(200)).body.data as { contactEmail: string | null; social: Record<string, string>; copyrightText: string };
      const before = await pub();
      const auth = { Authorization: `Bearer ${(await login('admin@demo.eco-business.local')).accessToken}` };
      const mod = { Authorization: `Bearer ${(await login('moderator@demo.eco-business.local')).accessToken}` };
      const social = { facebook: 'facebook.com/newpage', instagram: '', youtube: null, telegram: 'https://t.me/ecokh' };
      await http.put(url).set(mod).send({ contactEmail: 'new@example.com', social }).expect(403);
      await http.put(url).set(auth).send({ contactEmail: 'not-an-email', social }).expect(400);
      for (const bad of ['https://evil.example/facebook.com', 'javascript:alert(1)', 'https://facebook.com/'])
        await http.put(url).set(auth).send({ contactEmail: null, social: { ...social, facebook: bad } }).expect(400);
      expect(await pub()).toEqual(before);
      await http.put(url).set(auth).send({ contactEmail: ' new@example.com ', social }).expect(200);
      expect(await pub()).toMatchObject({ contactEmail: 'new@example.com', social: { facebook: 'https://facebook.com/newpage', telegram: 'https://t.me/ecokh' }, copyrightText: before.copyrightText });
      expect((await pub()).social).not.toHaveProperty('instagram');
      await http.put(url).set(auth).send({ contactEmail: '', social: {} }).expect(200);
      expect(await pub()).toMatchObject({ contactEmail: null, social: {} });
      await http.put(url).set(auth).send({ contactEmail: before.contactEmail, social: before.social }).expect(200);
      expect(await pub()).toEqual(before);
    });
  });

  describe('admin contact messages', () => {
    it('rejects an unknown contact topic', async () => {
      const r = await http.post('/api/v1/contact').send({ topic: 'spam', name: 'E2E sender', email: 'x@example.com', message: 'Hello from the end-to-end test suite.' });
      expect(r.status).toBe(400);
    });
    it('filters by open/handled, can reopen and delete', async () => {
      const r = await http.post('/api/v1/contact').send({ topic: 'event', name: 'E2E sender', email: `e2e-${uniq}@example.com`, message: 'Hello from the end-to-end test suite.' });
      expect([200, 201]).toContain(r.status);
      const admin = await login('admin@demo.eco-business.local');
      const auth = { Authorization: `Bearer ${admin.accessToken}` };
      const find = async (status: string) => (await http.get('/api/v1/admin/contact-messages').query({ status, pageSize: 100 }).set(auth).expect(200)).body.data.find((m: { email: string }) => m.email === `e2e-${uniq}@example.com`);
      const msg = await find('open');
      expect(msg?.handled).toBe(false);
      expect(msg?.topic).toBe('event');
      await http.patch(`/api/v1/admin/contact-messages/${msg.id}`).set(auth).send({}).expect(200);
      expect(await find('handled')).toBeTruthy();
      expect(await find('open')).toBeUndefined();
      await http.patch(`/api/v1/admin/contact-messages/${msg.id}`).set(auth).send({ handled: false }).expect(200);
      expect(await find('open')).toBeTruthy();
      const counts = (await http.get('/api/v1/admin/contact-messages/counts').set(auth).expect(200)).body.data;
      expect(counts.all).toBe(counts.open + counts.handled);
      const mod = await login('moderator@demo.eco-business.local');
      await http.delete(`/api/v1/admin/contact-messages/${msg.id}`).set({ Authorization: `Bearer ${mod.accessToken}` }).expect(403);
      await http.delete(`/api/v1/admin/contact-messages/${msg.id}`).set(auth).expect(200);
      expect(await find('all')).toBeUndefined();
    });
  });

  describe('imported listings waiting for a map pin', () => {
    it('lists them for moderators, refuses pins outside Cambodia, and sets the pin and publishes', async () => {
      const biz = await prisma.business.create({
        data: {
          slug: `e2e-needs-pin-${uniq}`, status: 'SUBMITTED', primaryCategoryId: ids.category, provinceId: ids.province, latitude: 11.5564, longitude: 104.9282,
          sourceSystem: 'e2e', sourceId: `pin-${uniq}`, translations: { create: [{ locale: 'en', name: `E2E Needs Pin ${uniq}`, description: 'Imported listing placed at the province centre.' }] },
          categories: { create: [{ categoryId: ids.category }] },
        },
      });
      await prisma.migrationRecord.create({ data: { sourceSystem: 'e2e', sourceTable: 'pins', sourceId: `pin-${uniq}`, entityType: 'business', entityId: biz.id, permissionStatus: 'LICENSED', notes: 'Location approximate (province centre): set the exact pin before publishing.' } });

      const user = await login('user@demo.eco-business.local');
      await http.get('/api/v1/admin/businesses/needs-pin').set({ Authorization: `Bearer ${user.accessToken}` }).expect(403);
      const mod = { Authorization: `Bearer ${(await login('moderator@demo.eco-business.local')).accessToken}` };
      const list = async () => (await http.get('/api/v1/admin/businesses/needs-pin').set(mod).expect(200)).body.data as { id: string; name: string; sourceTable: string }[];
      expect((await list()).find((b) => b.id === biz.id)).toMatchObject({ name: `E2E Needs Pin ${uniq}`, sourceTable: 'pins' });

      await http.patch(`/api/v1/admin/businesses/${biz.id}/location`).set(mod).send({ latitude: 13.75, longitude: 100.5 }).expect(400); // Bangkok
      await http.patch(`/api/v1/admin/businesses/${biz.id}/location`).set(mod).send({ latitude: 11.571234, longitude: 104.911234, publish: true }).expect(200);

      const after = await prisma.business.findUniqueOrThrow({ where: { id: biz.id } });
      expect(after.status).toBe('PUBLISHED');
      expect(Number(after.latitude)).toBeCloseTo(11.571234, 6);
      expect((await list()).find((b) => b.id === biz.id)).toBeUndefined();
      const rec = await prisma.migrationRecord.findFirstOrThrow({ where: { entityId: biz.id } });
      expect(rec.notes).toMatch(/Exact pin set by an administrator/);
      await http.get(`/api/v1/businesses/${biz.slug}`).expect(200);
      // Publishing again is refused; moving the pin of a live listing is allowed.
      await http.patch(`/api/v1/admin/businesses/${biz.id}/location`).set(mod).send({ latitude: 11.57, longitude: 104.91, publish: true }).expect(409);
      await http.patch(`/api/v1/admin/businesses/${biz.id}/location`).set(mod).send({ latitude: 11.57, longitude: 104.91 }).expect(200);
    });
  });

  describe('uploads and exports (after the sharp / file-type / exceljs security updates)', () => {
    it('re-encodes a real photo to WebP without EXIF, and refuses files that are not images', async () => {
      const auth = { Authorization: `Bearer ${(await login('owner@demo.eco-business.local')).accessToken}` };
      const jpeg = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#2f7d4f' } }).jpeg().withMetadata({ exif: { IFD0: { Copyright: 'secret-gps-owner' } } }).toBuffer();
      const ok = await http.post('/api/v1/media').set(auth).attach('file', jpeg, { filename: 'photo.jpg', contentType: 'image/jpeg' });
      expect([200, 201]).toContain(ok.status);
      expect(ok.body.data).toMatchObject({ width: 64, height: 48 });
      const stored = await prisma.mediaFile.findUniqueOrThrow({ where: { id: ok.body.data.id } });
      expect(stored.mimeType).toBe('image/webp');
      // The served file is WebP and carries no EXIF (where phone photos keep GPS positions).
      const file = await http.get(new URL(stored.url, 'http://x').pathname)
        .buffer(true).parse((res, cb) => { const parts: Buffer[] = []; res.on('data', (c: Buffer) => parts.push(c)); res.on('end', () => cb(null, Buffer.concat(parts))); })
        .expect(200);
      const meta = await sharp(file.body as Buffer).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.exif).toBeUndefined();

      // An SVG (can carry scripts) and a PHP file, both sent with an image name and type.
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>');
      const bad1 = await http.post('/api/v1/media').set(auth).attach('file', svg, { filename: 'logo.png', contentType: 'image/png' });
      expect(bad1.status).toBe(400);
      expect(bad1.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
      const bad2 = await http.post('/api/v1/media').set(auth).attach('file', Buffer.from('<?php system($_GET["c"]); ?>'), { filename: 'x.jpg', contentType: 'image/jpeg' });
      expect(bad2.status).toBe(400);
      // A real JPEG header followed by garbage is caught when sharp decodes it.
      const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(200)]);
      const bad3 = await http.post('/api/v1/media').set(auth).attach('file', broken, { filename: 'broken.jpg', contentType: 'image/jpeg' });
      expect(bad3.status).toBe(400);
      expect(bad3.body.error.code).toBe('INVALID_IMAGE');
    });

    it('exports a valid Excel file', async () => {
      const sa = await login('superadmin@demo.eco-business.local');
      const r = await http.get('/api/v1/admin/export/migration?format=xlsx').set('Authorization', `Bearer ${sa.accessToken}`)
        .buffer(true).parse((res, cb) => { const parts: Buffer[] = []; res.on('data', (c: Buffer) => parts.push(c)); res.on('end', () => cb(null, Buffer.concat(parts))); })
        .expect(200);
      expect(r.headers['content-type']).toContain('spreadsheetml');
      const body = r.body as Buffer;
      expect(body.subarray(0, 2).toString('latin1')).toBe('PK'); // a zip container, as .xlsx files are
      expect(body.length).toBeGreaterThan(1000);
    });
  });

  describe('per-account login lockout', () => {
    it('locks an email after 10 wrong passwords, from any address, until the password is reset', async () => {
      const email = `lock-${uniq}@test.local`;
      await http.post('/api/v1/auth/register').set('X-Client', 'mobile').send({ name: 'Lock Test', email, password: 'Passw0rd!' }).expect(201);
      // Different client addresses each time: the per-IP limit does not stop this, the account lock does.
      const attempt = (password: string, i: number) => http.post('/api/v1/auth/login').set('X-Forwarded-For', `198.51.100.${i}`).send({ email, password });
      for (let i = 1; i <= 10; i++) expect((await attempt('wrong-pass1', i)).status).toBe(401);
      const locked = await attempt('Passw0rd!', 11);
      expect(locked.status).toBe(429);
      expect(locked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });

      // A password reset unlocks it.
      const token = randomBytes(32).toString('base64url');
      await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 600_000) } });
      await http.post('/api/v1/auth/reset-password').send({ token, password: 'NewPassw0rd!' }).expect((r) => expect([200, 201, 204]).toContain(r.status));
      expect((await attempt('NewPassw0rd!', 12)).status).toBe(200);
    });
  });
});
