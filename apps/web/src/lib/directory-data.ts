// Server-side data shared by the directory, category pages and home page.
import { CATEGORY_GROUP_SLUGS, CATEGORY_GROUPS, type CategoryGroup } from '@eco/shared-types';
import { serverApi, safe } from '@/lib/api-server';

/** Real number of listings per directory group (a listing in two categories is counted once). */
export async function loadGroupCounts(): Promise<Record<'ALL' | CategoryGroup, number>> {
  const total = async (group?: string) => (await safe(serverApi.businesses.search({ group, pageSize: 1 }), null))?.meta.total ?? 0;
  const [ALL, FOOD_DRINK, ACCOMMODATION, ECO_BUSINESS] = await Promise.all([total(), ...CATEGORY_GROUPS.map((g) => total(CATEGORY_GROUP_SLUGS[g]))]);
  return { ALL, FOOD_DRINK, ACCOMMODATION, ECO_BUSINESS } as Record<'ALL' | CategoryGroup, number>;
}

export async function loadFilterData() {
  const [categories, provinces, services, materials, ecoActions, groupCounts] = await Promise.all([
    safe(serverApi.taxonomy.categories(), []),
    safe(serverApi.taxonomy.provinces(), []),
    safe(serverApi.taxonomy.services(), []),
    safe(serverApi.taxonomy.materials(), []),
    safe(serverApi.taxonomy.ecoActions(), []),
    loadGroupCounts(),
  ]);
  return { categories, provinces, services, materials, ecoActions, groupCounts };
}
