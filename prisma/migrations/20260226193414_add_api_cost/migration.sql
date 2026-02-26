-- AlterTable
ALTER TABLE "Digest" ADD COLUMN     "apiCostUsd" DOUBLE PRECISION,
ADD COLUMN     "totalInputTokens" INTEGER,
ADD COLUMN     "totalOutputTokens" INTEGER;
