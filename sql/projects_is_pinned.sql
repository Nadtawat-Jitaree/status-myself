-- เพิ่มคอลัมน์ is_pinned สำหรับปักหมุดโปรเจกต์เพื่อ Focus (ไม่จำกัดจำนวน)
ALTER TABLE public.projects
ADD COLUMN IF NOT EXISTS is_pinned boolean DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_projects_user_pinned_created
ON public.projects (user_id, is_pinned DESC, created_at DESC);
