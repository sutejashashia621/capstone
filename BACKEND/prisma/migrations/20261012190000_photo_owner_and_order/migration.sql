-- DropIndex
DROP INDEX "DonationPhoto_donationId_idx";

-- CreateIndex
CREATE INDEX "DonationPhoto_createdAt_idx" ON "DonationPhoto"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DonationPhoto_donationId_position_key" ON "DonationPhoto"("donationId", "position");

-- AddForeignKey
ALTER TABLE "DonationPhoto" ADD CONSTRAINT "DonationPhoto_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
