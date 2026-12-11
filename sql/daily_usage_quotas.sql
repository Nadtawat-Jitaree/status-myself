-- ============================================================================
-- Daily Usage Quotas (จำกัดจำนวนการสร้างรายการ 500 transactions / วัน)
-- Run this script in Supabase SQL Editor
-- ============================================================================

-- 1. ตารางเก็บตัวนับการใช้งานรายวัน (ใช้ Composite PK แทนการทำ SELECT COUNT(*))
CREATE TABLE IF NOT EXISTS public.daily_usage_quotas (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resource_type text NOT NULL,
  usage_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Bangkok')::date,
  tx_count integer NOT NULL DEFAULT 0 CHECK (tx_count >= 0),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT daily_usage_quotas_pkey PRIMARY KEY (user_id, resource_type, usage_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_usage_quotas_date
  ON public.daily_usage_quotas(usage_date);

-- 2. เปิด Row Level Security (RLS)
-- อนุญาตให้ผู้ใช้ดูโควต้าของตัวเองได้ แต่ห้ามแก้ไขโดยตรง (แก้ไขได้เฉพาะ Trigger SECURITY DEFINER)
ALTER TABLE public.daily_usage_quotas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own daily_usage_quotas" ON public.daily_usage_quotas;
CREATE POLICY "Users can view own daily_usage_quotas"
  ON public.daily_usage_quotas
  FOR SELECT
  USING (auth.uid() = user_id);

-- 3. Trigger Function แบบ Atomic Check & Increment
CREATE OR REPLACE FUNCTION public.enforce_daily_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_resource text := TG_ARGV[0];
  v_limit    integer := TG_ARGV[1]::integer;
  v_today    date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_user_id  uuid;
  v_count    integer;
BEGIN
  -- รองรับทั้งตารางที่ใช้ user_id และ created_by (เช่น tasks)
  v_user_id := COALESCE(
    NULLIF(to_jsonb(NEW)->>'user_id', '')::uuid,
    NULLIF(to_jsonb(NEW)->>'created_by', '')::uuid,
    auth.uid()
  );

  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.daily_usage_quotas (user_id, resource_type, usage_date, tx_count, updated_at)
  VALUES (v_user_id, v_resource, v_today, 1, now())
  ON CONFLICT (user_id, resource_type, usage_date)
  DO UPDATE SET
    tx_count   = daily_usage_quotas.tx_count + 1,
    updated_at = now()
  RETURNING tx_count INTO v_count;

  IF v_count > v_limit THEN
    RAISE EXCEPTION 'DAILY_LIMIT_EXCEEDED:%:%', v_resource, v_limit
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

-- 4. ผูก Trigger เข้ากับทั้ง 5 หมวด (500 transactions / วัน)

-- 4.1 Notes
DROP TRIGGER IF EXISTS trg_quota_notes ON public.notes;
CREATE TRIGGER trg_quota_notes
  BEFORE INSERT ON public.notes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('notes', '500');

-- 4.2 Project & Tasks
DROP TRIGGER IF EXISTS trg_quota_projects ON public.projects;
CREATE TRIGGER trg_quota_projects
  BEFORE INSERT ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('projects', '500');

DROP TRIGGER IF EXISTS trg_quota_tasks ON public.tasks;
CREATE TRIGGER trg_quota_tasks
  BEFORE INSERT ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('tasks', '500');

-- 4.3 ปฏิทิน (Daily Logs = Daily Notes & Mood, Log Items = สิ่งที่ทำ/รายการงาน)
-- หมายเหตุ: นับเฉพาะ INSERT (การสร้างวันใหม่/รายการใหม่) ไม่นับ UPDATE เพื่อไม่ให้กระทบการแก้ไขบันทึกประจำวัน
DROP TRIGGER IF EXISTS trg_quota_daily_logs ON public.daily_logs;
CREATE TRIGGER trg_quota_daily_logs
  BEFORE INSERT ON public.daily_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('calendar_logs', '500');

DROP TRIGGER IF EXISTS trg_quota_log_items ON public.log_items;
CREATE TRIGGER trg_quota_log_items
  BEFORE INSERT ON public.log_items
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('calendar_items', '500');

-- 4.4 ทักษะ (Qualities & Transactions)
DROP TRIGGER IF EXISTS trg_quota_qualities ON public.qualities;
CREATE TRIGGER trg_quota_qualities
  BEFORE INSERT ON public.qualities
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('qualities', '500');

DROP TRIGGER IF EXISTS trg_quota_quality_tx ON public.quality_transactions;
CREATE TRIGGER trg_quota_quality_tx
  BEFORE INSERT ON public.quality_transactions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('quality_tx', '500');

-- 4.5 ภารกิจรายวัน (Daily Missions & Completions)
DROP TRIGGER IF EXISTS trg_quota_daily_missions ON public.daily_missions;
CREATE TRIGGER trg_quota_daily_missions
  BEFORE INSERT ON public.daily_missions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('daily_missions', '500');

DROP TRIGGER IF EXISTS trg_quota_mission_completions ON public.daily_mission_completions;
CREATE TRIGGER trg_quota_mission_completions
  BEFORE INSERT ON public.daily_mission_completions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_daily_quota('mission_completions', '500');
