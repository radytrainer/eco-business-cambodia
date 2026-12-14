-- Video and infographic content (Environmental Info section migrated from the old site).
ALTER TYPE "ArticleType" ADD VALUE IF NOT EXISTS 'VIDEO';
ALTER TYPE "ArticleType" ADD VALUE IF NOT EXISTS 'INFOGRAPHIC';
ALTER TABLE "articles" ADD COLUMN "mediaUrl" VARCHAR(600);
ALTER TABLE "articles" ADD COLUMN "language" VARCHAR(80);
