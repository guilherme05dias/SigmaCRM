ALTER TYPE "ConversationCloseMode" ADD VALUE IF NOT EXISTS 'WITH_PROMOTION';

ALTER TABLE "Settings"
  ADD COLUMN IF NOT EXISTS "weekly_promotion_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "weekly_promotion_description" TEXT,
  ADD COLUMN IF NOT EXISTS "weekly_promotion_image_url" TEXT,
  ADD COLUMN IF NOT EXISTS "weekly_promotion_storage_path" TEXT,
  ADD COLUMN IF NOT EXISTS "weekly_promotion_file_name" TEXT,
  ADD COLUMN IF NOT EXISTS "weekly_promotion_mime_type" TEXT;

UPDATE "Settings"
SET "closingMessage" = 'Atendimento encerrado. Se precisar de algo, envie uma nova mensagem.'
WHERE lower(coalesce("closingMessage", '')) LIKE '%1 a 10%'
  AND (
    lower("closingMessage") LIKE '%avalia%'
    OR lower("closingMessage") LIKE '%nota%'
  );
