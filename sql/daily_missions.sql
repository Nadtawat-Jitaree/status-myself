-- ============================================================================
-- Daily Missions (ภารกิจรายวัน) Schema & RLS Policies
-- Run this script in Supabase SQL Editor
-- ============================================================================

-- 1. ตารางภารกิจรายวัน (ทำซ้ำทุกวัน)
CREATE TABLE IF NOT EXISTS public.daily_missions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  mission_type text NOT NULL DEFAULT 'main' CHECK (mission_type IN ('main', 'side')),
  schedule_type text NOT NULL DEFAULT 'daily' CHECK (schedule_type IN ('daily', 'weekdays')),
  schedule_days integer[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}'::integer[],
  is_active boolean NOT NULL DEFAULT true,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT daily_missions_pkey PRIMARY KEY (id)
);

-- กรณีสร้างตารางไว้ก่อนหน้าแล้ว ให้เพิ่มคอลัมน์ใหม่แบบ idempotent
ALTER TABLE public.daily_missions
  ADD COLUMN IF NOT EXISTS mission_type text NOT NULL DEFAULT 'main' CHECK (mission_type IN ('main', 'side')),
  ADD COLUMN IF NOT EXISTS schedule_type text NOT NULL DEFAULT 'daily' CHECK (schedule_type IN ('daily', 'weekdays')),
  ADD COLUMN IF NOT EXISTS schedule_days integer[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}'::integer[];

CREATE INDEX IF NOT EXISTS idx_daily_missions_user_active
  ON public.daily_missions(user_id, is_active, order_index);

-- 2. ตารางเชื่อมภารกิจรายวัน <-> คุณสมบัติ (1 | 3 | 5)
CREATE TABLE IF NOT EXISTS public.daily_mission_qualities (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  mission_id uuid NOT NULL REFERENCES public.daily_missions(id) ON DELETE CASCADE,
  quality_id uuid NOT NULL REFERENCES public.qualities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  level integer NOT NULL CHECK (level = ANY (ARRAY[1, 3, 5])),
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT daily_mission_qualities_pkey PRIMARY KEY (id),
  CONSTRAINT daily_mission_qualities_unique UNIQUE (mission_id, quality_id)
);

CREATE INDEX IF NOT EXISTS idx_daily_mission_qualities_mission
  ON public.daily_mission_qualities(mission_id);

-- 3. ตารางบันทึกการทำภารกิจสำเร็จรายวัน (Zero-Cron Daily Reset)
CREATE TABLE IF NOT EXISTS public.daily_mission_completions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  mission_id uuid NOT NULL REFERENCES public.daily_missions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  completion_date date NOT NULL,
  completed_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT daily_mission_completions_pkey PRIMARY KEY (id),
  CONSTRAINT daily_mission_completions_unique UNIQUE (mission_id, user_id, completion_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_mission_completions_user_date
  ON public.daily_mission_completions(user_id, completion_date);

-- 4. เพิ่มคอลัมน์อ้างอิงใน quality_transactions
ALTER TABLE public.quality_transactions
  ADD COLUMN IF NOT EXISTS daily_mission_id uuid REFERENCES public.daily_missions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS daily_mission_title text,
  ADD COLUMN IF NOT EXISTS completion_date date;

CREATE INDEX IF NOT EXISTS idx_quality_transactions_daily_mission
  ON public.quality_transactions(user_id, daily_mission_id, completion_date)
  WHERE daily_mission_id IS NOT NULL;

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.daily_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_mission_qualities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_mission_completions ENABLE ROW LEVEL SECURITY;

-- Policies for daily_missions
DROP POLICY IF EXISTS "Users can manage own daily_missions" ON public.daily_missions;
CREATE POLICY "Users can manage own daily_missions"
  ON public.daily_missions
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policies for daily_mission_qualities
DROP POLICY IF EXISTS "Users can manage own daily_mission_qualities" ON public.daily_mission_qualities;
CREATE POLICY "Users can manage own daily_mission_qualities"
  ON public.daily_mission_qualities
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policies for daily_mission_completions
DROP POLICY IF EXISTS "Users can manage own daily_mission_completions" ON public.daily_mission_completions;
CREATE POLICY "Users can manage own daily_mission_completions"
  ON public.daily_mission_completions
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
