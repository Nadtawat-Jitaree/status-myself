"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Plus,
  RefreshCw,
  Settings2,
  Sparkles,
} from "lucide-react";
import { useDailyMissions } from "./DailyMissionsProvider";
import { QualityIconRenderer } from "@/lib/lucide-icons";
import { Button } from "@/components/ui/button";
import type { DailyMission } from "@/features/daily-quests/actions/daily-missions";

const STORAGE_KEY = "nj_daily_checklist_expanded";

export function FloatingDailyChecklist() {
  const pathname = usePathname();
  const {
    isPremium,
    isLoading,
    missions,
    pendingIds,
    refreshMissions,
    toggleCompletion,
  } = useDailyMissions();
  const [expanded, setExpanded] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "true") {
        setExpanded(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await refreshMissions();
    } finally {
      setIsRefreshing(false);
    }
  };

  const {
    mainMissions,
    sideMissions,
    mainCompleted,
    sideCompleted,
    totalCount,
    completedCount,
  } = useMemo(() => {
    const main = missions.filter((m) => m.mission_type !== "side");
    const side = missions.filter((m) => m.mission_type === "side");
    const mainDone = main.filter((m) => m.is_completed_today).length;
    const sideDone = side.filter((m) => m.is_completed_today).length;
    return {
      mainMissions: main,
      sideMissions: side,
      mainCompleted: mainDone,
      sideCompleted: sideDone,
      totalCount: missions.length,
      completedCount: mainDone + sideDone,
    };
  }, [missions]);

  // แสดงเฉพาะสมาชิก Premium และซ่อนระหว่างโหลดครั้งแรก
  if (!mounted || isLoading || !isPremium) {
    return null;
  }

  const allCompleted = totalCount > 0 && completedCount === totalCount;
  const allMainDone =
    mainMissions.length > 0 && mainCompleted === mainMissions.length;
  const progressPercent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const renderMissionItem = (mission: DailyMission) => {
    const done = mission.is_completed_today;
    const isPending = pendingIds.has(mission.id);
    const isDisabled = isPending || isRefreshing;

    return (
      <button
        key={mission.id}
        type="button"
        disabled={isDisabled}
        onClick={() => {
          if (!isDisabled) toggleCompletion(mission.id);
        }}
        className={`w-full text-left flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors duration-200 ${
          isDisabled ? "" : "active:scale-[0.99]"
        } ${
          done
            ? `border-emerald-200/80 bg-emerald-50/75 ${isDisabled ? "" : "hover:bg-emerald-50"}`
            : `border-slate-200/60 bg-slate-50/60 ${isDisabled ? "" : "hover:bg-slate-100/70 hover:border-slate-300/70"}`
        } ${
          isRefreshing
            ? "opacity-60 cursor-not-allowed"
            : isPending
            ? "opacity-75 cursor-wait"
            : "cursor-pointer"
        }`}
      >
        {/* Checkbox */}
        <span
          className={`mt-0.5 flex h-4.5 w-4.5 min-w-[18px] min-h-[18px] items-center justify-center rounded-md border transition-colors duration-200 ${
            done
              ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
              : "border-slate-300 bg-white text-transparent"
          }`}
        >
          <Check className="h-3 w-3 stroke-[3]" />
        </span>

        {/* Title + Quality Rewards */}
        <div className="flex-1 min-w-0">
          <p
            className={`text-xs leading-snug transition-colors duration-200 ${
              done
                ? "line-through text-emerald-700 font-medium"
                : "text-slate-700 font-medium"
            }`}
          >
            {mission.title}
          </p>

          {mission.qualities.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {mission.qualities.map((q) => (
                <span
                  key={q.quality_id}
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    done
                      ? "bg-emerald-100/80 text-emerald-700"
                      : "bg-white text-slate-600 border border-slate-200/70"
                  }`}
                >
                  <QualityIconRenderer
                    iconName={q.quality_icon}
                    className="h-2.5 w-2.5 shrink-0"
                    color={done ? undefined : q.quality_color}
                  />
                  <span className="truncate max-w-[90px]">{q.quality_name}</span>
                  <span className="font-bold">+{q.level}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="fixed top-[106px] mt-4 md:mt-0 md:top-[68px] right-3 sm:right-6 z-30 flex flex-col items-end">
      {/* ── โหมดหุบ (Collapsed Pill) ── */}
      {!expanded ? (
        <Button
          type="button"
          variant="outline"
          onClick={toggleExpanded}
          aria-expanded={false}
          className={`group h-auto rounded-full border px-3.5 py-2 text-xs font-semibold shadow-sm transition-colors duration-200 active:scale-95 ${
            allCompleted
              ? "border-emerald-200/90 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800"
              : "border-slate-200/80 bg-white text-slate-700 hover:border-slate-300"
          }`}
        >
          {allCompleted ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <ListChecks className="h-4 w-4 text-emerald-700 shrink-0" />
          )}
          <span>ภารกิจวันนี้</span>
          {totalCount === 0 ? (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold leading-none text-slate-600">
              0/0
            </span>
          ) : (
            <div className="flex items-center gap-1">
              {mainMissions.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    allMainDone
                      ? "bg-emerald-700 text-white"
                      : "bg-emerald-700/10 text-emerald-800"
                  }`}
                >
                  หลัก {mainCompleted}/{mainMissions.length}
                </span>
              )}
              {sideMissions.length > 0 && (
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600">
                  รอง {sideCompleted}/{sideMissions.length}
                </span>
              )}
            </div>
          )}
          <ChevronDown className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-y-0.5" />
        </Button>
      ) : (
        /* ── โหมดขยาย (Expanded Minimal Card) ── */
        <div
          className="w-[calc(100vw-24px)] max-w-[350px] rounded-2xl border border-slate-200/80 bg-white shadow-lg overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
          role="region"
          aria-label="เช็กลิสต์ภารกิจรายวัน"
        >
          {/* แถบ Progress ด้านบนสุด */}
          <div className="h-1 w-full bg-slate-100">
            <div
              className={`h-full transition-[width] duration-300 ${
                allCompleted || allMainDone ? "bg-emerald-600" : "bg-primary"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-xl shrink-0 ${
                  allCompleted || allMainDone
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-emerald-700/10 text-emerald-800"
                }`}
              >
                {allCompleted ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <ListChecks className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-xs font-bold text-slate-800 truncate">
                    ภารกิจรายวัน
                  </span>
                  {mainMissions.length > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        allMainDone
                          ? "bg-emerald-700 text-white"
                          : "bg-emerald-700/10 text-emerald-800"
                      }`}
                    >
                      หลัก {mainCompleted}/{mainMissions.length}
                    </span>
                  )}
                  {sideMissions.length > 0 && (
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600">
                      รอง {sideCompleted}/{sideMissions.length}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 leading-tight mt-0.5">
                  {allCompleted
                    ? "เยี่ยมมาก! ทำครบทุกภารกิจแล้ว"
                    : allMainDone
                    ? "ภารกิจหลักครบแล้ว • ทำภารกิจรองต่อได้"
                    : "กดเพื่อติ๊กทำเสร็จและรับทักษะ"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleRefresh}
                disabled={isRefreshing}
                title="รีเฟรชข้อมูลล่าสุด"
                aria-label="รีเฟรชข้อมูลล่าสุด"
                className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-700 disabled:pointer-events-auto disabled:cursor-not-allowed"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                />
              </Button>
              {pathname !== "/system/daily-quests" && (
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-700"
                >
                  <Link href="/system/daily-quests" title="จัดการภารกิจรายวัน">
                    <Settings2 className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={toggleExpanded}
                title="หุบเช็กลิสต์"
                aria-expanded={true}
                className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <ChevronUp className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Checklist Body (แยกบน-ล่าง: ภารกิจหลัก / ภารกิจรอง) */}
          <div className="max-h-[55vh] overflow-y-auto p-2.5 space-y-3">
            {missions.length === 0 ? (
              <div className="py-6 px-3 text-center space-y-2">
                <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <Sparkles className="h-4 w-4" />
                </div>
                <p className="text-xs text-slate-500">
                  ยังไม่มีภารกิจที่กำหนดทำวันนี้
                </p>
                <Button
                  asChild
                  size="sm"
                  className="px-3 text-[11px] font-semibold"
                >
                  <Link href="/system/daily-quests">
                    <Plus className="h-3.5 w-3.5" />
                    <span>เพิ่มภารกิจแรก</span>
                  </Link>
                </Button>
              </div>
            ) : (
              <>
                {mainMissions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="inline-flex items-center rounded-md bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                        ภารกิจหลัก
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-800">
                        {mainCompleted}/{mainMissions.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {mainMissions.map(renderMissionItem)}
                    </div>
                  </div>
                )}

                {sideMissions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200/80">
                        ภารกิจรอง
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {sideCompleted}/{sideMissions.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {sideMissions.map(renderMissionItem)}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
