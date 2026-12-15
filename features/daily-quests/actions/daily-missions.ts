"use server";

import { createClient } from "@/lib/supabase/server";
import { getSubscriptionInfo } from "@/features/billing/lib/subscription";
import { revalidatePath } from "next/cache";
import type { SelectedQualityInput } from "@/features/qualities/actions/qualities";

export type ScheduleType = "daily" | "weekdays";
export type MissionType = "main" | "side";

export interface DailyMissionQualityItem {
  quality_id: string;
  level: 1 | 3 | 5;
  quality_name: string;
  quality_icon: string;
  quality_color: string;
}

export interface DailyMission {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  mission_type: MissionType;
  schedule_type: ScheduleType;
  schedule_days: number[];
  is_active: boolean;
  order_index: number;
  created_at: string;
  updated_at: string;
  qualities: DailyMissionQualityItem[];
  is_scheduled_today: boolean;
  is_completed_today: boolean;
  completed_at: string | null;
}

export interface TodayMissionsResponse {
  isPremium: boolean;
  dateKey: string;
  missions: DailyMission[];
}

const LEVEL_LABEL_MAP: Record<number, string> = {
  1: "ปกติ (+1)",
  3: "กลาง (+3)",
  5: "มาก (+5)",
};

/**
 * คืนค่าวันที่ปัจจุบันในเขตเวลา Asia/Bangkok รูปแบบ YYYY-MM-DD
 */
function getBangkokDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * คืนค่าวันในสัปดาห์ (0=อาทิตย์ .. 6=เสาร์) จาก dateKey (YYYY-MM-DD)
 */
function getDayOfWeekFromKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function isMissionScheduledForDay(
  scheduleType: ScheduleType,
  scheduleDays: number[],
  dayOfWeek: number
): boolean {
  if (scheduleType === "daily") return true;
  return scheduleDays.includes(dayOfWeek);
}

function normalizeSchedule(
  scheduleType?: ScheduleType,
  scheduleDays?: number[]
): { schedule_type: ScheduleType; schedule_days: number[] } {
  const type: ScheduleType = scheduleType === "weekdays" ? "weekdays" : "daily";
  if (type === "daily") {
    return { schedule_type: "daily", schedule_days: [0, 1, 2, 3, 4, 5, 6] };
  }
  const cleanDays = Array.from(
    new Set(
      (scheduleDays || []).filter(
        (d) => Number.isInteger(d) && d >= 0 && d <= 6
      )
    )
  ).sort((a, b) => a - b);

  if (cleanDays.length === 0) {
    throw new Error("กรุณาเลือกอย่างน้อย 1 วันในสัปดาห์");
  }
  return { schedule_type: "weekdays", schedule_days: cleanDays };
}

/**
 * ตรวจสอบสิทธิ์ผู้ใช้และ Premium สำหรับ Server Actions
 */
async function requirePremiumUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const sub = await getSubscriptionInfo();
  if (!sub || !sub.isPremium) {
    throw new Error("ฟีเจอร์นี้สงวนสิทธิ์สำหรับสมาชิก Premium เท่านั้น");
  }

  return { supabase, user };
}

/**
 * รวมข้อมูล missions + qualities + completions ของวันที่กำหนด
 */
async function fetchMissionsWithDetails(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  dateKey: string,
  onlyActive: boolean
): Promise<DailyMission[]> {
  let missionsQuery = supabase
    .from("daily_missions")
    .select("*")
    .eq("user_id", userId)
    .order("order_index", { ascending: true })
    .order("created_at", { ascending: true });

  if (onlyActive) {
    missionsQuery = missionsQuery.eq("is_active", true);
  }

  const [missionsRes, completionsRes] = await Promise.all([
    missionsQuery,
    supabase
      .from("daily_mission_completions")
      .select("mission_id, completed_at")
      .eq("user_id", userId)
      .eq("completion_date", dateKey),
  ]);

  if (missionsRes.error) {
    throw new Error(missionsRes.error.message);
  }

  const rawMissions = missionsRes.data || [];
  if (rawMissions.length === 0) return [];

  const missionIds = rawMissions.map((m) => m.id);
  const { data: mqData, error: mqError } = await supabase
    .from("daily_mission_qualities")
    .select("mission_id, quality_id, level, qualities(id, name, icon, color)")
    .in("mission_id", missionIds)
    .eq("user_id", userId);

  if (mqError) {
    throw new Error(mqError.message);
  }

  const completionMap = new Map<string, string>();
  for (const row of completionsRes.data || []) {
    completionMap.set(row.mission_id, row.completed_at);
  }

  const qualitiesByMission = new Map<string, DailyMissionQualityItem[]>();
  for (const row of mqData || []) {
    const qObj = Array.isArray(row.qualities) ? row.qualities[0] : row.qualities;
    if (!qObj) continue;
    const list = qualitiesByMission.get(row.mission_id) || [];
    list.push({
      quality_id: row.quality_id,
      level: row.level as 1 | 3 | 5,
      quality_name: qObj.name || "ทักษะ",
      quality_icon: qObj.icon || "Star",
      quality_color: qObj.color || "#6366f1",
    });
    qualitiesByMission.set(row.mission_id, list);
  }

  const todayDayOfWeek = getDayOfWeekFromKey(dateKey);

  return rawMissions.map((m) => {
    const completedAt = completionMap.get(m.id) ?? null;
    const missionType: MissionType =
      m.mission_type === "side" ? "side" : "main";
    const scheduleType: ScheduleType =
      m.schedule_type === "weekdays" ? "weekdays" : "daily";
    const scheduleDays: number[] = Array.isArray(m.schedule_days)
      ? m.schedule_days
      : [0, 1, 2, 3, 4, 5, 6];
    return {
      id: m.id,
      user_id: m.user_id,
      title: m.title,
      description: m.description ?? null,
      mission_type: missionType,
      schedule_type: scheduleType,
      schedule_days: scheduleDays,
      is_active: m.is_active,
      order_index: m.order_index,
      created_at: m.created_at,
      updated_at: m.updated_at,
      qualities: qualitiesByMission.get(m.id) || [],
      is_scheduled_today: isMissionScheduledForDay(
        scheduleType,
        scheduleDays,
        todayDayOfWeek
      ),
      is_completed_today: completedAt !== null,
      completed_at: completedAt,
    };
  });
}

/**
 * ดึงภารกิจรายวันสำหรับ Floating Checklist (เฉพาะที่เปิดใช้งานและตรงกับวันนี้)
 */
export async function getTodayMissionsAction(): Promise<TodayMissionsResponse> {
  const dateKey = getBangkokDateKey();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { isPremium: false, dateKey, missions: [] };
  }

  const sub = await getSubscriptionInfo();
  if (!sub || !sub.isPremium) {
    return { isPremium: false, dateKey, missions: [] };
  }

  const allActive = await fetchMissionsWithDetails(supabase, user.id, dateKey, true);
  const missions = allActive.filter((m) => m.is_scheduled_today);
  return { isPremium: true, dateKey, missions };
}

/**
 * ดึงภารกิจรายวันทั้งหมดสำหรับหน้าจัดการ (/system/daily-quests)
 */
export async function getAllDailyMissions(): Promise<{
  dateKey: string;
  missions: DailyMission[];
}> {
  const { supabase, user } = await requirePremiumUser();
  const dateKey = getBangkokDateKey();
  const missions = await fetchMissionsWithDetails(supabase, user.id, dateKey, false);
  return { dateKey, missions };
}

/**
 * สร้างภารกิจรายวันใหม่พร้อมผูกทักษะ
 */
export async function createDailyMission(payload: {
  title: string;
  description?: string;
  mission_type?: MissionType;
  schedule_type?: ScheduleType;
  schedule_days?: number[];
  qualities: SelectedQualityInput[];
}): Promise<{ success: boolean; data: DailyMission }> {
  const { supabase, user } = await requirePremiumUser();
  const trimmedTitle = payload.title.trim();
  if (!trimmedTitle) {
    throw new Error("กรุณาระบุชื่อภารกิจ");
  }

  const missionType: MissionType =
    payload.mission_type === "side" ? "side" : "main";
  const schedule = normalizeSchedule(payload.schedule_type, payload.schedule_days);

  const { data: existing } = await supabase
    .from("daily_missions")
    .select("order_index")
    .eq("user_id", user.id)
    .order("order_index", { ascending: false })
    .limit(1);

  const nextOrder = existing && existing.length > 0 ? existing[0].order_index + 1 : 0;

  const { data: inserted, error } = await supabase
    .from("daily_missions")
    .insert([
      {
        user_id: user.id,
        title: trimmedTitle,
        description: payload.description?.trim() || null,
        mission_type: missionType,
        schedule_type: schedule.schedule_type,
        schedule_days: schedule.schedule_days,
        is_active: true,
        order_index: nextOrder,
      },
    ])
    .select()
    .single();

  if (error || !inserted) {
    throw new Error(error?.message || "ไม่สามารถสร้างภารกิจได้");
  }

  if (payload.qualities && payload.qualities.length > 0) {
    const mqInsert = payload.qualities.map((q) => ({
      mission_id: inserted.id,
      quality_id: q.quality_id,
      user_id: user.id,
      level: q.level,
    }));

    const { error: mqError } = await supabase
      .from("daily_mission_qualities")
      .insert(mqInsert);

    if (mqError) {
      throw new Error(mqError.message);
    }
  }

  const dateKey = getBangkokDateKey();
  const all = await fetchMissionsWithDetails(supabase, user.id, dateKey, false);
  const created = all.find((m) => m.id === inserted.id);

  revalidatePath("/system/daily-quests");
  return {
    success: true,
    data: created || {
      ...inserted,
      mission_type: missionType,
      schedule_type: schedule.schedule_type,
      schedule_days: schedule.schedule_days,
      qualities: [],
      is_scheduled_today: isMissionScheduledForDay(
        schedule.schedule_type,
        schedule.schedule_days,
        getDayOfWeekFromKey(dateKey)
      ),
      is_completed_today: false,
      completed_at: null,
    },
  };
}

/**
 * แก้ไขภารกิจรายวันและทักษะที่ได้รับ
 */
export async function updateDailyMission(
  id: string,
  payload: {
    title: string;
    description?: string;
    mission_type?: MissionType;
    schedule_type?: ScheduleType;
    schedule_days?: number[];
    is_active?: boolean;
    qualities: SelectedQualityInput[];
  }
): Promise<{ success: boolean }> {
  const { supabase, user } = await requirePremiumUser();
  const trimmedTitle = payload.title.trim();
  if (!trimmedTitle) {
    throw new Error("กรุณาระบุชื่อภารกิจ");
  }

  const missionType: MissionType =
    payload.mission_type === "side" ? "side" : "main";
  const schedule = normalizeSchedule(payload.schedule_type, payload.schedule_days);

  const updateFields: Record<string, unknown> = {
    title: trimmedTitle,
    description: payload.description?.trim() || null,
    mission_type: missionType,
    schedule_type: schedule.schedule_type,
    schedule_days: schedule.schedule_days,
    updated_at: new Date().toISOString(),
  };
  if (payload.is_active !== undefined) {
    updateFields.is_active = payload.is_active;
  }

  const { error: updateError } = await supabase
    .from("daily_missions")
    .update(updateFields)
    .eq("id", id)
    .eq("user_id", user.id);

  if (updateError) {
    throw new Error(updateError.message);
  }

  // ซิงค์ทักษะใหม่แทนของเดิม
  const { error: delError } = await supabase
    .from("daily_mission_qualities")
    .delete()
    .eq("mission_id", id)
    .eq("user_id", user.id);

  if (delError) {
    throw new Error(delError.message);
  }

  if (payload.qualities && payload.qualities.length > 0) {
    const mqInsert = payload.qualities.map((q) => ({
      mission_id: id,
      quality_id: q.quality_id,
      user_id: user.id,
      level: q.level,
    }));

    const { error: insError } = await supabase
      .from("daily_mission_qualities")
      .insert(mqInsert);

    if (insError) {
      throw new Error(insError.message);
    }
  }

  revalidatePath("/system/daily-quests");
  return { success: true };
}

/**
 * เปิด/ปิดการใช้งานภารกิจรายวัน
 */
export async function toggleDailyMissionActive(
  id: string,
  isActive: boolean
): Promise<{ success: boolean }> {
  const { supabase, user } = await requirePremiumUser();

  const { error } = await supabase
    .from("daily_missions")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/system/daily-quests");
  return { success: true };
}

/**
 * ลบภารกิจรายวัน
 */
export async function deleteDailyMission(id: string): Promise<{ success: boolean }> {
  const { supabase, user } = await requirePremiumUser();

  const { error } = await supabase
    .from("daily_missions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/system/daily-quests");
  revalidatePath("/system/qualities");
  revalidatePath("/system/dashboard");
  return { success: true };
}

/**
 * ติ๊กทำภารกิจรายวันเสร็จ / ยกเลิกการทำเสร็จ (Idempotent + Sync แต้มทักษะ)
 */
export async function toggleDailyMissionCompletion(
  missionId: string,
  completed: boolean,
  clientDateKey?: string
): Promise<{ success: boolean; dateKey: string }> {
  const { supabase, user } = await requirePremiumUser();
  const dateKey = clientDateKey || getBangkokDateKey();

  if (completed) {
    // 1. บันทึกการทำเสร็จแบบ idempotent
    const { error: compError } = await supabase
      .from("daily_mission_completions")
      .upsert(
        [
          {
            mission_id: missionId,
            user_id: user.id,
            completion_date: dateKey,
            completed_at: new Date().toISOString(),
          },
        ],
        { onConflict: "mission_id,user_id,completion_date", ignoreDuplicates: true }
      );

    if (compError) {
      throw new Error(compError.message);
    }

    // 2. Idempotency check ใน quality_transactions ป้องกันแต้มเบิ้ล
    const { data: existingTxs } = await supabase
      .from("quality_transactions")
      .select("id")
      .eq("user_id", user.id)
      .eq("daily_mission_id", missionId)
      .eq("completion_date", dateKey)
      .limit(1);

    if (!existingTxs || existingTxs.length === 0) {
      const [missionRes, mqRes] = await Promise.all([
        supabase
          .from("daily_missions")
          .select("title")
          .eq("id", missionId)
          .eq("user_id", user.id)
          .single(),
        supabase
          .from("daily_mission_qualities")
          .select("quality_id, level, qualities(id, name, icon)")
          .eq("mission_id", missionId)
          .eq("user_id", user.id),
      ]);

      const missionTitle = missionRes.data?.title || "ภารกิจรายวัน";
      const mqRows = mqRes.data || [];

      if (mqRows.length > 0) {
        const transactionsInsert = mqRows.map((row) => {
          const qObj = Array.isArray(row.qualities) ? row.qualities[0] : row.qualities;
          return {
            user_id: user.id,
            quality_id: row.quality_id,
            note_id: null,
            task_id: null,
            project_id: null,
            daily_mission_id: missionId,
            daily_mission_title: missionTitle,
            completion_date: dateKey,
            quality_name: qObj?.name || "ทักษะ",
            quality_icon: qObj?.icon || "Star",
            points_delta: row.level,
            level_label: LEVEL_LABEL_MAP[row.level] || `+${row.level}`,
            source: "daily_mission",
          };
        });

        const { error: txError } = await supabase
          .from("quality_transactions")
          .insert(transactionsInsert);

        if (txError) {
          throw new Error(txError.message);
        }
      }
    }
  } else {
    // ยกเลิก: ลบ completion และ revoke แต้มทักษะของวันนั้น
    const [delComp, delTx] = await Promise.all([
      supabase
        .from("daily_mission_completions")
        .delete()
        .eq("mission_id", missionId)
        .eq("user_id", user.id)
        .eq("completion_date", dateKey),
      supabase
        .from("quality_transactions")
        .delete()
        .eq("daily_mission_id", missionId)
        .eq("user_id", user.id)
        .eq("completion_date", dateKey),
    ]);

    if (delComp.error) throw new Error(delComp.error.message);
    if (delTx.error) throw new Error(delTx.error.message);
  }

  revalidatePath("/system/daily-quests");
  revalidatePath("/system/qualities");
  revalidatePath("/system/dashboard");
  return { success: true, dateKey };
}
