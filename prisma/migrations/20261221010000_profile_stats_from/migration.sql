-- When the Progress tab's success-day counts and average calorie burn start-- counting from (a reset; the check-ins themselves are kept).
ALTER TABLE "profiles" ADD COLUMN "statsFrom" TIMESTAMP(3);

-- Reda asked on 2026-12-21 to reset those counts: they start from that day.
UPDATE "profiles" SET "statsFrom" = '2026-12-21 00:00:00' WHERE "slug" = 'ME';
