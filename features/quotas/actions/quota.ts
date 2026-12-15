"use server";

import { createClient } from "@/lib/supabase/server";
import {
  getBangkokDateString,
  QUOTA_RESOURCE_CONFIG,
  type QuotaResourceType,
  type ResourceQuotaStatus,
} from "@/features/quotas/lib/daily-quota";

function buildQuotaStatus(resourceType: QuotaResourceType, used: number): ResourceQuotaStatus {
  const config = QUOTA_RESOURCE_CONFIG[resourceType];
  const safeUsed = Math.max(0, used);
  const remaining = Math.max(0, config.limit - safeUsed);

  return {
    resourceType,
    label: config.label,
    used: safeUsed,
    limit: config.limit,
    remaining,
    isExceeded: safeUsed >= config.limit,
  };
}

/**
 * ดึงสถานะโควต้าคงเหลือรายวันของทุกหมวดสำหรับผู้ใช้ปัจจุบัน
 */
export async function getDailyQuotas(): Promise<Record<QuotaResourceType, ResourceQuotaStatus>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const today = getBangkokDateString();
  const { data, error } = await supabase
    .from("daily_usage_quotas")
    .select("resource_type, tx_count")
    .eq("user_id", user.id)
    .eq("usage_date", today);

  if (error) {
    throw new Error(error.message);
  }

  const countMap = new Map<string, number>();
  for (const row of data ?? []) {
    countMap.set(row.resource_type, row.tx_count ?? 0);
  }

  const result = {} as Record<QuotaResourceType, ResourceQuotaStatus>;
  for (const key of Object.keys(QUOTA_RESOURCE_CONFIG) as QuotaResourceType[]) {
    result[key] = buildQuotaStatus(key, countMap.get(key) ?? 0);
  }

  return result;
}

/**
 * ดึงสถานะโควต้าคงเหลือรายวันเฉพาะหมวดที่ระบุ
 */
export async function getResourceQuota(resourceType: QuotaResourceType): Promise<ResourceQuotaStatus> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const today = getBangkokDateString();
  const { data, error } = await supabase
    .from("daily_usage_quotas")
    .select("tx_count")
    .eq("user_id", user.id)
    .eq("resource_type", resourceType)
    .eq("usage_date", today)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return buildQuotaStatus(resourceType, data?.tx_count ?? 0);
}
