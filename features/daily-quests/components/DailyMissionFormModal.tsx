"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { X, ListChecks, Loader2, Sparkles } from "lucide-react";
import type { Quality, SelectedQualityInput } from "@/features/qualities/actions/qualities";
import type {
  DailyMission,
  MissionType,
  ScheduleType,
} from "@/features/daily-quests/actions/daily-missions";
import { QualityPicker } from "@/features/qualities/components/QualityPicker";
import { Button } from "@/components/ui/button";

const WEEKDAY_OPTIONS = [
  { value: 1, label: "จ." },
  { value: 2, label: "อ." },
  { value: 3, label: "พ." },
  { value: 4, label: "พฤ." },
  { value: 5, label: "ศ." },
  { value: 6, label: "ส." },
  { value: 0, label: "อา." },
];

interface DailyMissionFormModalProps {
  open: boolean;
  onClose: () => void;
  qualities: Quality[];
  editingMission?: DailyMission | null;
  onSubmit: (payload: {
    title: string;
    description?: string;
    mission_type: MissionType;
    schedule_type: ScheduleType;
    schedule_days: number[];
    qualities: SelectedQualityInput[];
  }) => Promise<void>;
}

export function DailyMissionFormModal({
  open,
  onClose,
  qualities,
  editingMission,
  onSubmit,
}: DailyMissionFormModalProps) {
  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [missionType, setMissionType] = useState<MissionType>("main");
  const [scheduleType, setScheduleType] = useState<ScheduleType>("daily");
  const [scheduleDays, setScheduleDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [selectedQualities, setSelectedQualities] = useState<SelectedQualityInput[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (editingMission) {
      setTitle(editingMission.title);
      setDescription(editingMission.description || "");
      setMissionType(editingMission.mission_type || "main");
      setScheduleType(editingMission.schedule_type || "daily");
      setScheduleDays(
        editingMission.schedule_days?.length
          ? editingMission.schedule_days
          : [1, 2, 3, 4, 5]
      );
      setSelectedQualities(
        editingMission.qualities.map((q) => ({
          quality_id: q.quality_id,
          level: q.level,
        }))
      );
    } else {
      setTitle("");
      setDescription("");
      setMissionType("main");
      setScheduleType("daily");
      setScheduleDays([1, 2, 3, 4, 5]);
      setSelectedQualities([]);
    }
    setError(null);
  }, [open, editingMission]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open || !mounted) return null;

  const activeQualities = qualities.filter((q) => q.is_active);

  const toggleDay = (day: number) => {
    setScheduleDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("กรุณาระบุชื่อภารกิจ");
      return;
    }

    if (scheduleType === "weekdays" && scheduleDays.length === 0) {
      setError("กรุณาเลือกอย่างน้อย 1 วันในสัปดาห์");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || undefined,
        mission_type: missionType,
        schedule_type: scheduleType,
        schedule_days:
          scheduleType === "daily" ? [0, 1, 2, 3, 4, 5, 6] : scheduleDays,
        qualities: selectedQualities,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก");
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 animate-in fade-in duration-200"
      onClick={() => !isSubmitting && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          disabled={isSubmitting}
          className="absolute right-4 top-4 text-muted-foreground hover:text-foreground"
          aria-label="ปิด"
        >
          <X className="w-5 h-5" />
        </Button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
            <ListChecks className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {editingMission ? "แก้ไขภารกิจรายวัน" : "เพิ่มภารกิจรายวัน"}
            </h2>
            <p className="text-xs text-muted-foreground">
              ภารกิจจะรีเซ็ตเป็นยังไม่ทำทุกวันใหม่โดยอัตโนมัติ
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* ชื่อภารกิจ */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              ชื่อภารกิจ <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น อ่านหนังสือ 30 นาที, ดื่มน้ำ 2 ลิตร, ทบทวนบทเรียน"
              maxLength={120}
              autoFocus
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-colors"
            />
          </div>

          {/* รายละเอียด */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              รายละเอียดเพิ่มเติม <span className="text-slate-400 font-normal">(ไม่บังคับ)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ระบุรายละเอียดหรือเป้าหมายย่อยของภารกิจนี้..."
              rows={2}
              maxLength={400}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-colors resize-none"
            />
          </div>

          {/* ประเภทภารกิจ */}
          <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <label className="text-xs font-semibold text-foreground block">
                  ประเภทภารกิจ
                </label>
                <span className="text-[11px] text-muted-foreground">
                  {missionType === "main"
                    ? "ภารกิจหลักที่โฟกัสเป็นสำคัญ"
                    : "ภารกิจรอง ทำเสริมเมื่อมีเวลา"}
                </span>
              </div>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-muted border border-border/60 gap-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setMissionType("main")}
                  className={`h-7 px-3 text-xs font-semibold transition-colors ${
                    missionType === "main"
                      ? "bg-emerald-700 text-white hover:bg-emerald-800 hover:text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  ภารกิจหลัก
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setMissionType("side")}
                  className={`h-7 px-3 text-xs font-semibold transition-colors ${
                    missionType === "side"
                      ? "bg-slate-200 text-slate-800 hover:bg-slate-300 hover:text-slate-900 shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  ภารกิจรอง
                </Button>
              </div>
            </div>
          </div>

          {/* ประเภทวันแสดงภารกิจ */}
          <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-foreground">
                วันที่แสดงภารกิจ
              </label>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-muted border border-border/60">
                <Button
                  type="button"
                  size="sm"
                  variant={scheduleType === "daily" ? "default" : "ghost"}
                  onClick={() => setScheduleType("daily")}
                  className="h-7 px-3 text-xs"
                >
                  ทุกวัน
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={scheduleType === "weekdays" ? "default" : "ghost"}
                  onClick={() => setScheduleType("weekdays")}
                  className="h-7 px-3 text-xs"
                >
                  เลือกวัน
                </Button>
              </div>
            </div>

            {scheduleType === "weekdays" && (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAY_OPTIONS.map((day) => {
                    const selected = scheduleDays.includes(day.value);
                    return (
                      <Button
                        key={day.value}
                        type="button"
                        size="sm"
                        variant={selected ? "default" : "outline"}
                        onClick={() => toggleDay(day.value)}
                        className="h-8 px-0 text-xs font-semibold"
                      >
                        {day.label}
                      </Button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>เลือกด่วน:</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setScheduleDays([1, 2, 3, 4, 5])}
                    className="h-6 px-2 text-[11px]"
                  >
                    จ.-ศ.
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setScheduleDays([0, 6])}
                    className="h-6 px-2 text-[11px]"
                  >
                    ส.-อา.
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* ทักษะที่ได้รับ */}
          {activeQualities.length > 0 ? (
            <QualityPicker
              qualities={activeQualities}
              value={selectedQualities}
              onChange={setSelectedQualities}
              label="ทักษะที่ได้รับเมื่อทำเสร็จ"
              sublabel="เลือกทักษะและระดับแต้ม"
            />
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center space-y-2">
              <Sparkles className="w-5 h-5 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500">
                คุณยังไม่มีรายการทักษะในระบบ
              </p>
              <Link
                href="/system/qualities"
                onClick={onClose}
                className="inline-block text-xs font-semibold text-blue-600 hover:underline"
              >
                ไปสร้างทักษะก่อน →
              </Link>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-600">
              {error}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              ยกเลิก
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="px-5"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingMission ? "บันทึกการแก้ไข" : "สร้างภารกิจ"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
