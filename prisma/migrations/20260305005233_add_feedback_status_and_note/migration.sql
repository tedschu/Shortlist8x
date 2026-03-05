-- AlterTable
ALTER TABLE "Feedback" ADD COLUMN     "adminNote" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'unseen';
