-- Version the two-week schedule template by start date, so changing it no
-- longer rewrites past calendar days (see resolveCycleTemplates in
-- lib/schedule.ts).

-- Every template saved so far has been in effect since the cycle anchor.
ALTER TABLE "schedule_templates" ADD COLUMN "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT '2026-08-17 00:00:00';
ALTER TABLE "schedule_templates" ALTER COLUMN "effectiveFrom" DROP DEFAULT;

DROP INDEX "schedule_templates_profileId_slotIndex_key";
CREATE UNIQUE INDEX "schedule_templates_profileId_effectiveFrom_slotIndex_key" ON "schedule_templates"("profileId", "effectiveFrom", "slotIndex");

-- Reda's winter split, from 2026-12-03: gym Monday, Tuesday, Thursday and
-- Friday, rest Wednesday, run Saturday (long) and Sunday (5k pace). Both
-- weeks of the cycle are the same. Earlier dates keep the old template.
INSERT INTO "schedule_templates" ("id", "profileId", "effectiveFrom", "slotIndex", "dayType", "createdAt", "updatedAt")
SELECT 'winter2026_' || p."id" || '_' || s.slot, p."id", '2026-12-03 00:00:00', s.slot, s.day_type, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "profiles" p
CROSS JOIN (VALUES
  (0, 'GYM'), (1, 'GYM'), (2, 'REST'), (3, 'GYM'), (4, 'GYM'), (5, 'RUN'), (6, 'RUN'),
  (7, 'GYM'), (8, 'GYM'), (9, 'REST'), (10, 'GYM'), (11, 'GYM'), (12, 'RUN'), (13, 'RUN')
) AS s(slot, day_type)
WHERE p."slug" = 'ME'
ON CONFLICT DO NOTHING;

-- Reda's lift days, reorganized by body part. Each line is a body part with
-- the exercises that can fill it (first = that day's default), picked on the
-- day from a dropdown (see LiftSlot in lib/schedule.ts). Exercise names match
-- the ones already logged, so every exercise keeps its progress history.
-- "Sus" is the adductor machine. Once a week: adductors and abductors on
-- Front 1 (done as an alternating superset), traps on Back 1, rear delt on
-- Back 2.
UPDATE "workout_day_plans" w
SET "exercises" = v.exercises, "updatedAt" = CURRENT_TIMESTAMP
FROM "profiles" p, (VALUES
  ('A1', E'Chest: Dumbbell bench | Bench press | Chest press\nBicep: Preacher curl | Bicep curl\nSide delt: Lateral raise | Shoulder press\nQuad: Bulgarian split squat\nAbs: Abs\nAdductors: Sus\nAbductors: Abductor machine'),
  ('B1', E'Triceps: Skull crusher | Tricep pushdown\nUpper back: 1 arm kneeling row | Chest supported row\nLats: Lat pulldown | Pull ups\nHamstrings: RDL | Hamstring curl\nTraps: Shrugs'),
  ('A2', E'Chest: Bench press | Dumbbell bench | Chest press\nBicep: Bicep curl | Preacher curl\nSide delt: Lateral raise | Shoulder press\nQuad: Bulgarian split squat\nAbs: Abs'),
  ('B2', E'Triceps: Tricep pushdown | Skull crusher\nUpper back: Chest supported row | 1 arm kneeling row\nLats: Pull ups | Lat pulldown\nHamstrings: Hamstring curl | RDL\nRear delt: Reverse flys')
) AS v(day_key, exercises)
WHERE w."profileId" = p."id" AND p."slug" = 'ME' AND w."dayKey" = v.day_key;
