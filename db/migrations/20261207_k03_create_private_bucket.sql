-- 可选：仅在预检确认没有合适的既有Bucket后执行。不是默认要求另建Bucket。
-- PG Storage官方允许写storage.buckets；绝不手工写storage.objects。
-- 固定候选ID colorsense-private；复用同ID兼容Bucket时跳过本文件。
-- 只创建新桶；同ID已存在即停止，绝不覆盖配置。重跑也会停止。
BEGIN;
SET LOCAL row_security = off;
DO $bucket$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id='colorsense-private' OR name='colorsense-private') THEN
    RAISE EXCEPTION 'Bucket already exists: inspect and reuse if suitable; do not overwrite';
  END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='storage' AND c.relname IN ('buckets','objects') AND c.relrowsecurity)<>2 THEN
    RAISE EXCEPTION 'Platform Storage RLS must already be enabled; stop and inspect platform configuration';
  END IF;
  INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  VALUES ('colorsense-private','colorsense-private',false,8388608,
          ARRAY['image/jpeg','image/png','image/webp','image/gif']::text[]);
END;
$bucket$;
COMMIT;
SELECT id,name,created_at,public,file_size_limit,allowed_mime_types
FROM storage.buckets WHERE id='colorsense-private';
