"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  getTodayMissionsAction,
  toggleDailyMissionCompletion,
  type DailyMission,
} from "@/features/daily-quests/actions/daily-missions";

interface DailyMissionsContextValue {
  isPremium: boolean;
  isLoading: boolean;
  dateKey: string;
  missions: DailyMission[];
  pendingIds: Set<string>;
  refreshMissions: () => Promise<void>;
  toggleCompletion: (missionId: string) => Promise<void>;
}

const DailyMissionsContext = createContext<DailyMissionsContextValue | null>(null);

function getClientBangkokDateKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function DailyMissionsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isPremium, setIsPremium] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [dateKey, setDateKey] = useState<string>(() => getClientBangkokDateKey());
  const [missions, setMissions] = useState<DailyMission[]>([]);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const dateKeyRef = useRef(dateKey);
  dateKeyRef.current = dateKey;

  const refreshMissions = useCallback(async () => {
    try {
      const res = await getTodayMissionsAction();
      setIsPremium(res.isPremium);
      setDateKey(res.dateKey);
      setMissions(res.missions);
    } catch {
      // ไม่รบกวน UX หากโหลดไม่สำเร็จชั่วคราว
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMissions();
  }, [refreshMissions]);

  // รีเฟรชอัตโนมัติเมื่อข้ามวันใหม่ตอนผู้ใช้กลับมาเปิดแท็บ
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        const currentKey = getClientBangkokDateKey();
        if (currentKey !== dateKeyRef.current) {
          refreshMissions();
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [refreshMissions]);

  const toggleCompletion = useCallback(
    async (missionId: string) => {
      if (pendingIds.has(missionId)) return;

      const target = missions.find((m) => m.id === missionId);
      if (!target) return;

      const nextCompleted = !target.is_completed_today;
      const nowIso = new Date().toISOString();

      // Optimistic UI update
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.add(missionId);
        return next;
      });
      setMissions((prev) =>
        prev.map((m) =>
          m.id === missionId
            ? {
                ...m,
                is_completed_today: nextCompleted,
                completed_at: nextCompleted ? nowIso : null,
              }
            : m
        )
      );

      try {
        await toggleDailyMissionCompletion(
          missionId,
          nextCompleted,
          dateKeyRef.current
        );
      } catch {
        // Rollback เมื่อเกิดข้อผิดพลาด
        setMissions((prev) =>
          prev.map((m) =>
            m.id === missionId
              ? {
                  ...m,
                  is_completed_today: target.is_completed_today,
                  completed_at: target.completed_at,
                }
              : m
          )
        );
      } finally {
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(missionId);
          return next;
        });
      }
    },
    [missions, pendingIds]
  );

  const value = useMemo(
    () => ({
      isPremium,
      isLoading,
      dateKey,
      missions,
      pendingIds,
      refreshMissions,
      toggleCompletion,
    }),
    [
      isPremium,
      isLoading,
      dateKey,
      missions,
      pendingIds,
      refreshMissions,
      toggleCompletion,
    ]
  );

  return (
    <DailyMissionsContext.Provider value={value}>
      {children}
    </DailyMissionsContext.Provider>
  );
}

export function useDailyMissions() {
  const ctx = useContext(DailyMissionsContext);
  if (!ctx) {
    throw new Error("useDailyMissions must be used within DailyMissionsProvider");
  }
  return ctx;
}
