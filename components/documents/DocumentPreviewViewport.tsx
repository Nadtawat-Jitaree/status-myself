"use client";

import React, { useEffect, useRef, useState } from "react";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DocumentPreviewViewportProps {
  children: React.ReactNode;
  pageCount?: number;
  defaultFit?: boolean;
  className?: string;
}

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25];

export function DocumentPreviewViewport({
  children,
  pageCount = 1,
  defaultFit = true,
  className = "",
}: DocumentPreviewViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [zoomMode, setZoomMode] = useState<"fit" | number>(defaultFit ? "fit" : 1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateFit = () => {
      const available = el.clientWidth - 24;
      if (available > 0) {
        const next = Math.min(1, Math.max(0.35, available / 794));
        setFitScale(Number(next.toFixed(3)));
      }
    };

    updateFit();
    const observer = new ResizeObserver(updateFit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const activeScale = zoomMode === "fit" ? fitScale : zoomMode;
  const percentLabel = Math.round(activeScale * 100);

  const handleStepZoom = (delta: number) => {
    const base = zoomMode === "fit" ? fitScale : zoomMode;
    const next = Math.min(1.5, Math.max(0.35, Number((base + delta).toFixed(2))));
    setZoomMode(next);
  };

  // คำนวณขนาดกล่องให้พอดีกับเนื้อหาที่ถูก scale (1123px ต่อหน้า + gap 24px)
  const rawHeight = pageCount * 1123 + Math.max(0, pageCount - 1) * 24;
  const scaledWidth = Math.round(794 * activeScale);
  const scaledHeight = Math.round(rawHeight * activeScale);

  return (
    <div className={`flex flex-col ${className}`}>
      {/* Zoom / Fit Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200/80">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleStepZoom(-0.1)}
            className="h-7 w-7 p-0"
            title="ย่อ (Zoom Out)"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </Button>
          <span className="min-w-[46px] text-center text-xs font-semibold text-slate-700 tabular-nums">
            {percentLabel}%
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleStepZoom(0.1)}
            className="h-7 w-7 p-0"
            title="ขยาย (Zoom In)"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant={zoomMode === "fit" ? "default" : "outline"}
            size="sm"
            onClick={() => setZoomMode("fit")}
            className={`h-7 px-2.5 text-xs gap-1 ${
              zoomMode === "fit" ? "bg-slate-900 text-white" : ""
            }`}
          >
            <Maximize2 className="w-3 h-3" />
            Fit พอดีจอ
          </Button>
          {ZOOM_PRESETS.map((preset) => (
            <Button
              key={preset}
              type="button"
              variant={zoomMode === preset ? "default" : "outline"}
              size="sm"
              onClick={() => setZoomMode(preset)}
              className={`h-7 px-2 text-xs ${
                zoomMode === preset ? "bg-slate-900 text-white" : ""
              }`}
            >
              {Math.round(preset * 100)}%
            </Button>
          ))}
        </div>
      </div>

      {/* Scrollable Viewport */}
      <div ref={containerRef} className="w-full overflow-auto flex justify-center">
        <div
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
          }}
          className="relative shrink-0"
        >
          <div
            style={{
              width: "794px",
              transform: `scale(${activeScale})`,
              transformOrigin: "top left",
            }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
