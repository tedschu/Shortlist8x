ALTER TABLE "Preferences" ADD COLUMN IF NOT EXISTS "candidateProfile" TEXT;
ALTER TABLE "Preferences" ADD COLUMN IF NOT EXISTS "candidateProfileUpdatedAt" TIMESTAMP(3);
