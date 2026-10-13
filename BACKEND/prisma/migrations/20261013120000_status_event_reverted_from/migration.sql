-- AlterTable
-- Additive and nullable: existing events are unaffected (NULL = an ordinary forward event).
-- Set only when an administrator returns a donation to its previous stage; see StatusEvent.revertedFrom.
ALTER TABLE "StatusEvent" ADD COLUMN     "revertedFrom" "DonationStatus";
