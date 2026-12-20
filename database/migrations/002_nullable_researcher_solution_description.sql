-- Run manually in pgAdmin after 001 and before deploying the updated researcher form.
-- New applications omit the description. Existing text remains unchanged.
BEGIN;

ALTER TABLE "public"."ResearcherSubmission"
    ALTER COLUMN "solutionDescription" DROP NOT NULL;

COMMIT;
