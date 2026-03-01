-- AlterTable
ALTER TABLE "Preferences" ADD COLUMN     "suggestedCompanyNames" TEXT NOT NULL DEFAULT '[]',
ADD COLUMN     "suggestionsLastGeneratedAt" TIMESTAMP(3);
