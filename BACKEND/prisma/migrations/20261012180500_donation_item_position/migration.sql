-- DropIndex
DROP INDEX "DonationItem_donationId_idx";

-- AlterTable
ALTER TABLE "DonationItem" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "DonationItem_donationId_position_key" ON "DonationItem"("donationId", "position");

-- Public donation ids ("DON-<publicNumber>") begin at DON-1001. The init migration only
-- restarted the sequence; this also makes 1001 its start value, so a later RESTART in a
-- test database returns to 1001 and the rule is checkable from pg_sequences.
ALTER SEQUENCE "Donation_publicNumber_seq" START WITH 1001;
