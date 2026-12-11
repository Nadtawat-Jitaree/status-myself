export const DAILY_QUOTA_LIMIT = 500;

export const QUOTA_RESOURCE_CONFIG = {
  notes: {
    label: "Notes (บันทึก)",
    limit: DAILY_QUOTA_LIMIT,
  },
  projects: {
    label: "Project (โปรเจกต์)",
    limit: DAILY_QUOTA_LIMIT,
  },
  tasks: {
    label: "Project Tasks (งานในโปรเจกต์)",
    limit: DAILY_QUOTA_LIMIT,
  },
  calendar_logs: {
    label: "ปฏิทิน (บันทึกสรุป & Mood)",
    limit: DAILY_QUOTA_LIMIT,
  },
  calendar_items: {
    label: "ปฏิทิน (สิ่งที่ทำ / รายการงาน)",
    limit: DAILY_QUOTA_LIMIT,
  },
  qualities: {
    label: "ทักษะ (สร้างทักษะ)",
    limit: DAILY_QUOTA_LIMIT,
  },
  quality_tx: {
    label: "ทักษะ (บันทึกแต้ม XP)",
    limit: DAILY_QUOTA_LIMIT,
  },
  daily_missions: {
    label: "ภารกิจรายวัน (สร้างภารกิจ)",
    limit: DAILY_QUOTA_LIMIT,
  },
  mission_completions: {
    label: "ภารกิจรายวัน (ทำภารกิจสำเร็จ)",
    limit: DAILY_QUOTA_LIMIT,
  },
  documents: {
    label: "เอกสารธุรกิจ (ใบเสนอราคา/วางบิล/ใบเสร็จ)",
    limit: DAILY_QUOTA_LIMIT,
  },
  document_customers: {
    label: "รายชื่อลูกค้า (สำหรับออกเอกสาร)",
    limit: DAILY_QUOTA_LIMIT,
  },
} as const;

export type QuotaResourceType = keyof typeof QUOTA_RESOURCE_CONFIG;

export interface ResourceQuotaStatus {
  resourceType: QuotaResourceType;
  label: string;
  used: number;
  limit: number;
  remaining: number;
  isExceeded: boolean;
}

/**
 * คืนค่าวันที่ปัจจุบันใน Timezone Asia/Bangkok รูปแบบ YYYY-MM-DD
 * เพื่อให้ตรงกับการรีเซ็ตโควต้าใน PostgreSQL
 */
export function getBangkokDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * ตรวจสอบว่า Error จาก Supabase/PostgreSQL เป็น Quota Exceeded หรือไม่
 * หากใช่จะคืนข้อความภาษาไทยสำหรับแสดงให้ผู้ใช้
 */
export function parseQuotaError(error: unknown): string | null {
  if (!error) return null;

  const message =
    typeof error === "string"
      ? error
      : typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : "";

  const match = message.match(/DAILY_LIMIT_EXCEEDED:([a-z_]+):(\d+)/);
  if (!match) return null;

  const resourceKey = match[1] as QuotaResourceType;
  const limit = Number(match[2]) || DAILY_QUOTA_LIMIT;
  const label = QUOTA_RESOURCE_CONFIG[resourceKey]?.label ?? resourceKey;

  return `คุณสร้างรายการในหมวด "${label}" ครบโควต้า ${limit} ครั้งต่อวันแล้ว กรุณาลองใหม่ในวันพรุ่งนี้`;
}

/**
 * แปลง Error จาก Supabase โดยเช็ค Quota Error ก่อน หากไม่ใช่ให้คืน fallback หรือ error message เดิม
 */
export function getActionErrorMessage(error: unknown, fallback = "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง"): string {
  const quotaMsg = parseQuotaError(error);
  if (quotaMsg) return quotaMsg;

  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
}
