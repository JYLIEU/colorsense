-- 仅撤销本迁移创建并带对应标记的两个策略；不删除Bucket或任何对象。
-- 固定D私有桶。回滚会移除该桶普通角色的额外拒绝保护，
-- 原有宽泛策略可能重新生效：先停止使用/通过Storage API清空新桶，或评估既有策略后再执行。
BEGIN;
DO $rollback$
DECLARE
  target_bucket constant text := 'colorsense-private';
  item record;
  expected_marker text := 'colorsense:d:k03:20261207:bucket=' || target_bucket;
BEGIN
  IF target_bucket <> 'colorsense-private' THEN RAISE EXCEPTION 'Unexpected D bucket'; END IF;
  LOCK TABLE storage.objects, storage.buckets IN SHARE UPDATE EXCLUSIVE MODE;
  FOR item IN
    SELECT p.oid,p.polrelid,p.polname,p.polpermissive,p.polcmd,p.polroles FROM pg_policy p WHERE
      (p.polrelid='storage.objects'::regclass AND p.polname='cs_d_k03_private_objects_guard') OR
      (p.polrelid='storage.buckets'::regclass AND p.polname='cs_d_k03_private_buckets_guard')
  LOOP
    IF obj_description(item.oid,'pg_policy') IS DISTINCT FROM expected_marker
       OR item.polpermissive OR item.polcmd <> '*'
       OR cardinality(item.polroles) <> 2
       OR NOT (item.polroles @> ARRAY['anon'::regrole::oid,'authenticated'::regrole::oid]) THEN
      RAISE EXCEPTION 'Policy ownership marker mismatch; refusing rollback';
    END IF;
    EXECUTE format('DROP POLICY %I ON %s',item.polname,item.polrelid::regclass);
  END LOOP;
END;
$rollback$;
COMMIT;
