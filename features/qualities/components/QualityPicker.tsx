"use client";

import React, { useMemo } from "react";
import { Quality, SelectedQualityInput } from "@/features/qualities/actions/qualities";
import { QualityIconRenderer } from "@/lib/lucide-icons";
import { Sparkles, Loader2 } from "lucide-react";

interface QualityPickerProps {
  qualities: Quality[];
  value: SelectedQualityInput[];
  onChange: (val: SelectedQualityInput[]) => void;
  label?: string;
  sublabel?: string;
  isLoading?: boolean;
}

export function QualityPicker({
  qualities,
  value,
  onChange,
  label = "ทักษะที่ได้รับ",
  sublabel = "ติ๊กเพื่อรับแต้มเมื่อทำสำเร็จ",
  isLoading = false,
}: QualityPickerProps) {
  // O(1) Lookup Map: quality_id -> level (วางไว้ก่อน early return ตามกฎของ React Hooks)
  const selectedMap = useMemo(() => {
    const map = new Map<string, 1 | 3 | 5>();
    if (value) {
      for (let i = 0; i < value.length; i++) {
        map.set(value[i].quality_id, value[i].level);
      }
    }
    return map;
  }, [value]);

  // เรียงลำดับทักษะตามคะแนนแต้ม (points) จากมากไปน้อย
  const sortedQualities = useMemo(() => {
    if (!qualities) return [];
    return [...qualities].sort((a, b) => (b.points || 0) - (a.points || 0));
  }, [qualities]);

  if (sortedQualities.length === 0) {
    return null;
  }

  const toggleQuality = (qualityId: string) => {
    if (isLoading) return;
    if (selectedMap.has(qualityId)) {
      onChange(value.filter((item) => item.quality_id !== qualityId));
    } else {
      onChange([...value, { quality_id: qualityId, level: 1 }]);
    }
  };

  const changeLevel = (qualityId: string, level: 1 | 3 | 5) => {
    if (isLoading) return;
    if (!selectedMap.has(qualityId)) {
      onChange([...value, { quality_id: qualityId, level }]);
    } else {
      onChange(
        value.map((item) =>
          item.quality_id === qualityId ? { ...item, level } : item
        )
      );
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <Sparkles className={`w-3.5 h-3.5 text-primary ${isLoading ? "animate-pulse" : ""}`} />
          {label}
          {isLoading && (
            <span className="flex items-center gap-1 text-[10px] text-primary font-normal ml-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              กำลังโหลด...
            </span>
          )}
        </label>
        <span className="text-[11px] text-muted-foreground">
          {sublabel}
        </span>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {sortedQualities.slice(0, 4).map((q) => (
            <div
              key={q.id}
              className="p-2.5 rounded-xl border border-border/60 bg-muted/20 animate-pulse flex items-center gap-2 h-[46px]"
            >
              <div className="w-4 h-4 rounded bg-muted/80 shrink-0" />
              <div
                className="w-6 h-6 rounded-md opacity-40 shrink-0"
                style={{ backgroundColor: q.color || "#2563eb" }}
              />
              <div className="h-3.5 w-24 bg-muted/80 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {sortedQualities.map((q) => {
            const checked = selectedMap.has(q.id);
            const currentLevel = selectedMap.get(q.id) ?? 1;

            return (
              <div
                key={q.id}
                className={`p-2.5 rounded-xl border transition-colors flex flex-col gap-2 ${
                  checked
                    ? "bg-accent/40 border-primary/50 text-foreground"
                    : "bg-background border-border text-foreground hover:bg-muted/40"
                }`}
              >
                {/* Checkbox Header */}
                <div
                  className="flex items-center gap-2 cursor-pointer select-none"
                  onClick={() => toggleQuality(q.id)}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleQuality(q.id)}
                    className="w-4 h-4 rounded text-primary focus:ring-ring border-input cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  />
                  <div
                    className="w-6 h-6 rounded-md flex items-center justify-center text-white flex-shrink-0"
                    style={{ backgroundColor: q.color || "#2563eb" }}
                  >
                    <QualityIconRenderer iconName={q.icon} className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-medium truncate block">
                      {q.name}
                    </span>
                  </div>
                </div>

                {/* Level Selector Options (แสดงเมื่อติ๊กเลือก) */}
                {checked && (
                  <div className="flex items-center gap-1 pt-1 border-t border-border/60 justify-between">
                    <span className="text-[10px] text-muted-foreground">ระดับ:</span>
                    <div className="inline-flex rounded-lg p-0.5 bg-muted/70 border border-border">
                      {([
                        { lvl: 1, label: "+1 ปกติ" },
                        { lvl: 3, label: "+3 กลาง" },
                        { lvl: 5, label: "+5 มาก" },
                      ] as const).map((opt) => (
                        <button
                          key={opt.lvl}
                          type="button"
                          onClick={() => changeLevel(q.id, opt.lvl)}
                          className={`px-2 py-0.5 text-[10px] font-medium rounded-md transition-colors ${
                            currentLevel === opt.lvl
                              ? "bg-background text-foreground font-semibold shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
