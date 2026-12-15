import { Suspense } from "react";
import { Metadata } from "next";
import { requirePremiumAccess } from "@/features/billing/lib/subscription";
import { getAllDailyMissions } from "@/features/daily-quests/actions/daily-missions";
import { getQualities } from "@/features/qualities/actions/qualities";
import { DailyMissionManager } from "@/features/daily-quests/components/DailyMissionManager";

export const metadata: Metadata = {
  title: "ภารกิจรายวัน | ระบบจัดการ",
  description: "จัดการเช็กลิสต์ภารกิจรายวันและทักษะที่ได้รับ",
};

function DailyMissionsLoading() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
      <p className="text-sm font-semibold text-slate-500 animate-pulse">
        กำลังโหลดภารกิจรายวัน...
      </p>
    </div>
  );
}

async function DailyMissionsContainer() {
  await requirePremiumAccess();
  const [missionsRes, qualities] = await Promise.all([
    getAllDailyMissions(),
    getQualities(),
  ]);

  return (
    <DailyMissionManager
      initialMissions={missionsRes.missions}
      initialDateKey={missionsRes.dateKey}
      qualities={qualities}
    />
  );
}

export default function DailyQuestsPage() {
  return (
    <div className="w-full pt-4">
      <Suspense fallback={<DailyMissionsLoading />}>
        <DailyMissionsContainer />
      </Suspense>
    </div>
  );
}
