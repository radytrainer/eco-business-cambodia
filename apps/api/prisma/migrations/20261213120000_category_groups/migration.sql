-- Category groups: top-level directory sections (Food & Drink, Accommodation, Eco-Businesses),
-- shown as the "Eco-Biz Directory" menu and directory tabs. Admins can change a category's group.
CREATE TYPE "CategoryGroup" AS ENUM ('FOOD_DRINK', 'ACCOMMODATION', 'ECO_BUSINESS');
ALTER TABLE "categories" ADD COLUMN "group" "CategoryGroup" NOT NULL DEFAULT 'ECO_BUSINESS';
CREATE INDEX "categories_group_idx" ON "categories"("group");

-- Existing categories that belong to the other two groups.
UPDATE "categories" SET "group" = 'FOOD_DRINK' WHERE "slug" = 'sustainable-restaurants-cafes';
UPDATE "categories" SET "group" = 'ACCOMMODATION' WHERE "slug" = 'sustainable-accommodation';
