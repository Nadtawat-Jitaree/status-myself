"use client";

import React, { useMemo, useState, useEffect } from "react";
import Image from "next/image";
import Swal from "@/lib/swal";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Edit3,
  ListChecks,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Quality, SelectedQualityInput } from "@/features/qualities/actions/qualities";
import {
  createDailyMission,
  deleteDailyMission,
  getAllDailyMissions,
  toggleDailyMissionActive,
  updateDailyMission,
  type DailyMission,
  type MissionType,
  type ScheduleType,
} from "@/features/daily-quests/actions/daily-missions";
import { QualityIconRenderer } from "@/lib/lucide-icons";
import { useDailyMissions } from "./DailyMissionsProvider";
import { DailyMissionFormModal } from "./DailyMissionFormModal";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/Pagination";

interface DailyMissionManagerProps {
  initialMissions: DailyMission[];
  initialDateKey: string;
  qualities: Quality[];
}

type FilterTab = "all" | "today" | "active" | "paused";

const DAY_LABELS: Record<number, string> = {
  0: "อา.",
  1: "จ.",
  2: "อ.",
  3: "พ.",
  4: "พฤ.",
  5: "ศ.",
  6: "ส.",
};

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const ITEMS_PER_PAGE = 6;

function formatScheduleLabel(mission: DailyMission): string {
  if (mission.schedule_type === "daily") return "ทุกวัน";
  const days = [...(mission.schedule_days || [])].sort((a, b) => a - b);
  if (days.length === 7) return "ทุกวัน";
  if (days.length === 5 && days.join(",") === "1,2,3,4,5") return "จ.-ศ.";
  if (days.length === 2 && days.join(",") === "0,6") return "ส.-อา.";
  return DAY_ORDER.filter((d) => days.includes(d))
    .map((d) => DAY_LABELS[d])
    .join(" ");
}

export function DailyMissionManager({
  initialMissions,
  initialDateKey,
  qualities,
}: DailyMissionManagerProps) {
  const {
    missions: contextMissions,
    pendingIds,
    toggleCompletion,
    refreshMissions,
  } = useDailyMissions();

  const [missions, setMissions] = useState<DailyMission[]>(initialMissions);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMission, setEditingMission] = useState<DailyMission | null>(null);

  // ซิงค์สถานะการติ๊กวันนี้จาก Context แบบ Real-time (กรณีผู้ใช้ติ๊กจาก Floating Checklist)
  const syncedMissions = useMemo(() => {
    const contextMap = new Map(contextMissions.map((m) => [m.id, m]));
    return missions.map((m) => {
      const ctx = contextMap.get(m.id);
      if (!ctx) return m;
      return {
        ...m,
        is_completed_today: ctx.is_completed_today,
        completed_at: ctx.completed_at,
      };
    });
  }, [missions, contextMissions]);

  const reloadAll = async () => {
    const [res] = await Promise.all([getAllDailyMissions(), refreshMissions()]);
    setMissions(res.missions);
  };

  const activeMissions = useMemo(
    () => syncedMissions.filter((m) => m.is_active),
    [syncedMissions]
  );

  const todayMissions = useMemo(
    () => syncedMissions.filter((m) => m.is_active && m.is_scheduled_today),
    [syncedMissions]
  );

  const mainTodayMissions = useMemo(
    () => todayMissions.filter((m) => m.mission_type !== "side"),
    [todayMissions]
  );

  const sideTodayMissions = useMemo(
    () => todayMissions.filter((m) => m.mission_type === "side"),
    [todayMissions]
  );

  const mainCompletedTodayCount = useMemo(
    () => mainTodayMissions.filter((m) => m.is_completed_today).length,
    [mainTodayMissions]
  );

  const sideCompletedTodayCount = useMemo(
    () => sideTodayMissions.filter((m) => m.is_completed_today).length,
    [sideTodayMissions]
  );

  const earnedPointsToday = useMemo(() => {
    let total = 0;
    for (const m of todayMissions) {
      if (!m.is_completed_today) continue;
      for (const q of m.qualities) {
        total += q.level;
      }
    }
    return total;
  }, [todayMissions]);

  const filteredMissions = useMemo(() => {
    if (filter === "today") return todayMissions;
    if (filter === "active") return activeMissions;
    if (filter === "paused") return syncedMissions.filter((m) => !m.is_active);
    return syncedMissions;
  }, [syncedMissions, todayMissions, activeMissions, filter]);

  const filteredMainMissions = useMemo(
    () => filteredMissions.filter((m) => m.mission_type !== "side"),
    [filteredMissions]
  );

  const filteredSideMissions = useMemo(
    () => filteredMissions.filter((m) => m.mission_type === "side"),
    [filteredMissions]
  );

  const totalPages = Math.ceil(filteredMissions.length / ITEMS_PER_PAGE);
  const pageStartIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const visibleMissions = filteredMissions.slice(
    pageStartIndex,
    pageStartIndex + ITEMS_PER_PAGE,
  );
  const visibleMainMissions = visibleMissions.filter(
    (mission) => mission.mission_type !== "side",
  );
  const visibleSideMissions = visibleMissions.filter(
    (mission) => mission.mission_type === "side",
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [filter]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);

  const mainProgressPercent =
    mainTodayMissions.length > 0
      ? Math.round((mainCompletedTodayCount / mainTodayMissions.length) * 100)
      : 0;

  const sideProgressPercent =
    sideTodayMissions.length > 0
      ? Math.round((sideCompletedTodayCount / sideTodayMissions.length) * 100)
      : 0;

  const handleOpenCreate = () => {
    setEditingMission(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (mission: DailyMission) => {
    setEditingMission(mission);
    setModalOpen(true);
  };

  const handleFormSubmit = async (payload: {
    title: string;
    description?: string;
    mission_type: MissionType;
    schedule_type: ScheduleType;
    schedule_days: number[];
    qualities: SelectedQualityInput[];
  }) => {
    if (editingMission) {
      await updateDailyMission(editingMission.id, payload);
    } else {
      await createDailyMission(payload);
    }
    await reloadAll();
    setCurrentPage(1);
  };

  const handleToggleActive = async (mission: DailyMission) => {
    const nextActive = !mission.is_active;
    setMissions((prev) =>
      prev.map((m) => (m.id === mission.id ? { ...m, is_active: nextActive } : m))
    );
    try {
      await toggleDailyMissionActive(mission.id, nextActive);
      await refreshMissions();
    } catch {
      await reloadAll();
    }
  };

  const handleDelete = async (mission: DailyMission) => {
    const result = await Swal.fire({
      icon: "warning",
      title: "ลบภารกิจรายวัน?",
      text: `ต้องการลบ "${mission.title}" ใช่หรือไม่ (แต้มที่คุณได้รับไปแล้วในอดีตจะยังคงอยู่)`,
      showCancelButton: true,
      confirmButtonText: "ลบภารกิจ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#e11d48",
      cancelButtonColor: "#94a3b8",
      customClass: {
        popup: "rounded-3xl",
        confirmButton: "rounded-xl font-semibold px-4 py-2",
        cancelButton: "rounded-xl font-medium px-4 py-2",
      },
    });

    if (!result.isConfirmed) return;

    await deleteDailyMission(mission.id);
    await reloadAll();
  };

  const formattedDate = useMemo(() => {
    try {
      const [y, m, d] = initialDateKey.split("-").map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString("th-TH", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return initialDateKey;
    }
  }, [initialDateKey]);

  return (
    <div className="mx-auto max-w-5xl pb-16 space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 sm:p-6 rounded-2xl border border-border bg-card">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-100/80 dark:bg-teal-950/50 p-2 border border-teal-200/60 dark:border-teal-800/40">
            <Image
              src="/DailyMisson.webp"
              alt="ภารกิจรายวัน"
              width={44}
              height={44}
              className="w-9 h-9 sm:w-11 sm:h-11 object-contain"
              unoptimized
            />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground border border-border mb-1">
              <Repeat className="w-3.5 h-3.5" />
              <span>ทำซ้ำทุกวัน • รีเซ็ตอัตโนมัติ</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              ภารกิจรายวัน
            </h1>
            <p className="text-xs text-muted-foreground">{formattedDate}</p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={handleOpenCreate}
          className="px-4 font-semibold self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>เพิ่มภารกิจ</span>
        </Button>
      </div>

      {/* ── Summary Stats ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* ภารกิจหลักวันนี้ */}
        <div className="rounded-2xl border border-emerald-200/80 bg-white/95 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center rounded-md bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white">
              ภารกิจหลักวันนี้
            </span>
            <CheckCircle2
              className={`w-4 h-4 ${
                mainTodayMissions.length > 0 &&
                mainCompletedTodayCount === mainTodayMissions.length
                  ? "text-emerald-700"
                  : "text-emerald-600/60"
              }`}
            />
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-emerald-800">
              {mainCompletedTodayCount}
            </span>
            <span className="text-xs font-medium text-slate-400">
              / {mainTodayMissions.length} ภารกิจ
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-emerald-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-700 transition-[width] duration-300"
              style={{ width: `${mainProgressPercent}%` }}
            />
          </div>
        </div>

        {/* ภารกิจรองวันนี้ */}
        <div className="rounded-2xl border border-slate-200/70 bg-white/95 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-200">
              ภารกิจรองวันนี้
            </span>
            <ListChecks className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-slate-800">
              {sideCompletedTodayCount}
            </span>
            <span className="text-xs font-medium text-slate-400">
              / {sideTodayMissions.length} ภารกิจ
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-slate-400 transition-[width] duration-300"
              style={{ width: `${sideProgressPercent}%` }}
            />
          </div>
        </div>

        {/* แต้มทักษะวันนี้ */}
        <div className="rounded-2xl border border-slate-200/70 bg-white/95 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              แต้มทักษะวันนี้
            </span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-emerald-700">
              +{earnedPointsToday}
            </span>
            <span className="text-xs font-medium text-slate-400">แต้ม</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            ทั้งหมด {syncedMissions.length} • เปิด {activeMissions.length} • พัก{" "}
            {syncedMissions.length - activeMissions.length}
          </p>
        </div>
      </div>

      {/* ── Filter Tabs ── */}
      <div className="inline-flex flex-wrap items-center p-1 bg-muted/50 rounded-xl border border-border/60 gap-1">
        {(
          [
            { key: "all", label: `ทั้งหมด (${syncedMissions.length})` },
            { key: "today", label: `วันนี้ (${todayMissions.length})` },
            { key: "active", label: `เปิดใช้งาน (${activeMissions.length})` },
            {
              key: "paused",
              label: `พักไว้ (${syncedMissions.length - activeMissions.length})`,
            },
          ] as { key: FilterTab; label: string }[]
        ).map((tab) => (
          <Button
            key={tab.key}
            type="button"
            variant={filter === tab.key ? "default" : "ghost"}
            size="sm"
            onClick={() => setFilter(tab.key)}
            className={`px-3.5 font-semibold transition-colors ${
              filter === tab.key
                ? ""
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {/* ── Checklist Cards ── */}
      {filteredMissions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white/80 p-10 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <ListChecks className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              {filter === "all"
                ? "ยังไม่มีภารกิจรายวัน"
                : "ไม่มีรายการในหมวดนี้"}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              สร้างภารกิจประจำวันและผูกกับทักษะเพื่อสะสมแต้มพัฒนาตัวเองทุกวัน
            </p>
          </div>
          {filter === "all" && (
            <Button
              type="button"
              size="sm"
              onClick={handleOpenCreate}
              className="px-4 font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มภารกิจแรก</span>
            </Button>
          )}
        </div>
      ) : (
        (() => {
          const renderMissionCard = (mission: DailyMission) => {
            const canCheckToday = mission.is_active && mission.is_scheduled_today;
            const done = mission.is_completed_today && canCheckToday;
            const isPending = pendingIds.has(mission.id);
            const scheduleLabel = formatScheduleLabel(mission);
            const isMain = mission.mission_type !== "side";

            return (
              <div
                key={mission.id}
                className={`group rounded-2xl border p-4 transition-colors duration-200 ${
                  !mission.is_active
                    ? "border-slate-200/60 bg-slate-50/60 opacity-75"
                    : done
                    ? "border-emerald-200/80 bg-emerald-50/70 shadow-xs"
                    : "border-slate-200/70 bg-white/95 hover:border-slate-300/80 shadow-xs"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  {/* Interactive Checkbox (เฉพาะภารกิจที่เปิดใช้งานและตรงกับวันนี้) */}
                  <button
                    type="button"
                    disabled={!canCheckToday || isPending}
                    onClick={() => toggleCompletion(mission.id)}
                    title={
                      !mission.is_active
                        ? "ภารกิจถูกพักไว้"
                        : !mission.is_scheduled_today
                        ? "ไม่ได้กำหนดให้ทำในวันนี้"
                        : done
                        ? "คลิกเพื่อยกเลิกการทำเสร็จ"
                        : "คลิกเพื่อทำภารกิจเสร็จ"
                    }
                    className={`mt-0.5 flex h-5 w-5 min-w-[20px] min-h-[20px] items-center justify-center rounded-md border transition-colors ${
                      !canCheckToday
                        ? "border-slate-200 bg-slate-100 text-transparent cursor-not-allowed"
                        : done
                        ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                        : "border-slate-300 bg-white text-transparent hover:border-primary"
                    } ${isPending ? "opacity-60 cursor-wait" : ""}`}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </button>

                  {/* Mission Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`text-sm font-semibold transition-colors ${
                          done
                            ? "line-through text-emerald-700"
                            : "text-slate-800"
                        }`}
                      >
                        {mission.title}
                      </h3>
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          isMain
                            ? "bg-emerald-700 text-white"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {isMain ? "ภารกิจหลัก" : "ภารกิจรอง"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground border border-border/60">
                        {mission.schedule_type === "daily" ? (
                          <Repeat className="w-2.5 h-2.5" />
                        ) : (
                          <CalendarDays className="w-2.5 h-2.5" />
                        )}
                        <span>{scheduleLabel}</span>
                      </span>
                      {!mission.is_active && (
                        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          พักไว้
                        </span>
                      )}
                      {mission.is_active && !mission.is_scheduled_today && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          ไม่ได้กำหนดทำวันนี้
                        </span>
                      )}
                      {done && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          เสร็จแล้ววันนี้
                        </span>
                      )}
                    </div>

                    {mission.description && (
                      <p
                        className={`mt-1 text-xs leading-relaxed ${
                          done ? "text-emerald-600/80" : "text-slate-500"
                        }`}
                      >
                        {mission.description}
                      </p>
                    )}

                    {/* Qualities Reward List */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {mission.qualities.length > 0 ? (
                        mission.qualities.map((q) => (
                          <span
                            key={q.quality_id}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                              done
                                ? "border-emerald-200 bg-emerald-100/70 text-emerald-800"
                                : "border-slate-200/70 bg-slate-50 text-slate-700"
                            }`}
                          >
                            <QualityIconRenderer
                              iconName={q.quality_icon}
                              className="w-3.5 h-3.5 shrink-0"
                              color={done ? undefined : q.quality_color}
                            />
                            <span>{q.quality_name}</span>
                            <span
                              className={`font-bold ${
                                done ? "text-emerald-700" : "text-blue-600"
                              }`}
                            >
                              +{q.level}
                            </span>
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          ไม่ได้ผูกทักษะเพิ่มเติม
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleToggleActive(mission)}
                      title={
                        mission.is_active
                          ? "พักภารกิจชั่วคราว"
                          : "เปิดใช้งานภารกิจ"
                      }
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    >
                      {mission.is_active ? (
                        <PauseCircle className="w-4 h-4" />
                      ) : (
                        <PlayCircle className="w-4 h-4 text-emerald-600" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleOpenEdit(mission)}
                      title="แก้ไขภารกิจ"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    >
                      <Edit3 className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(mission)}
                      title="ลบภารกิจ"
                      className="h-8 w-8 text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          };

          return (
            <div className="space-y-6">
              {visibleMainMissions.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white">
                        ภารกิจหลัก
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {filteredMainMissions.length} รายการ
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {visibleMainMissions.map(renderMissionCard)}
                  </div>
                </section>
              )}

              {visibleSideMissions.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 border border-slate-200">
                        ภารกิจรอง
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {filteredSideMissions.length} รายการ
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {visibleSideMissions.map(renderMissionCard)}
                  </div>
                </section>
              )}
            </div>
          );
        })()
      )}

      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />

      {/* Modal เพิ่ม/แก้ไขภารกิจ */}
      <DailyMissionFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        qualities={qualities}
        editingMission={editingMission}
        onSubmit={handleFormSubmit}
      />
    </div>
  );
}
