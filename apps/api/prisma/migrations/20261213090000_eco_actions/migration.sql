-- Eco-actions: practical sustainability measures a business takes (energy, water, plastic,
-- waste, community). Shown on business profiles and usable as a directory filter.

-- CreateEnum
CREATE TYPE "EcoActionGroup" AS ENUM ('ENERGY', 'WATER', 'PLASTIC', 'WASTE', 'COMMUNITY');

-- CreateTable
CREATE TABLE "eco_actions" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "nameEn" VARCHAR(160) NOT NULL,
    "nameKm" VARCHAR(160) NOT NULL,
    "group" "EcoActionGroup" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "eco_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_eco_actions" (
    "businessId" UUID NOT NULL,
    "ecoActionId" UUID NOT NULL,
    CONSTRAINT "business_eco_actions_pkey" PRIMARY KEY ("businessId","ecoActionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "eco_actions_slug_key" ON "eco_actions"("slug");
CREATE INDEX "eco_actions_group_sortOrder_idx" ON "eco_actions"("group", "sortOrder");
CREATE INDEX "business_eco_actions_ecoActionId_idx" ON "business_eco_actions"("ecoActionId");

-- AddForeignKey
ALTER TABLE "business_eco_actions" ADD CONSTRAINT "business_eco_actions_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_eco_actions" ADD CONSTRAINT "business_eco_actions_ecoActionId_fkey" FOREIGN KEY ("ecoActionId") REFERENCES "eco_actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
