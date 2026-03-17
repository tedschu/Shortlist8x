-- Drop the global slug unique constraint
DROP INDEX "Company_slug_key";

-- Create the correct per-user composite unique constraint
CREATE UNIQUE INDEX "Company_userId_slug_key" ON "Company"("userId", "slug");
