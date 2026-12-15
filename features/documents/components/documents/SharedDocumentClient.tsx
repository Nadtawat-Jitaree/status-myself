"use client";

import React, { useMemo, useRef, useState } from "react";
import { FileDown, ImageDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { calculateDocumentTotals } from "@/features/documents/lib/documents/calculator";
import {
  exportDocumentPdf,
  exportDocumentPngQueue,
  type ExportProgress,
} from "@/features/documents/lib/documents/exporter";
import type { DocumentRecord } from "@/features/documents/lib/documents/types";
import { DocumentPaper } from "./DocumentPaper";
import { DocumentPreviewViewport } from "./DocumentPreviewViewport";
import { paginateDocumentItems } from "@/features/documents/lib/documents/pagination";
import Swal from "@/lib/swal";

export function SharedDocumentClient({ doc }: { doc: DocumentRecord }) {
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [progress, setProgress] = useState<ExportProgress | null>(null);

  const totals = useMemo(
    () =>
      calculateDocumentTotals({
        items: doc.items || [],
        discountType: doc.discount_type,
        discountValue: Number(doc.discount_value || 0),
        vatMode: doc.vat_mode,
        vatRate: Number(doc.vat_rate || 0),
        whtRate: Number(doc.wht_rate || 0),
      }),
    [doc]
  );

  const getEls = () =>
    pageRefs.current.filter((el): el is HTMLDivElement => el !== null);

  const handlePng = async () => {
    try {
      await exportDocumentPngQueue(getEls(), doc.doc_number, setProgress);
      setProgress(null);
    } catch (err: any) {
      setProgress(null);
      Swal.fire("ไม่สามารถดาวน์โหลดได้", err?.message || "เกิดข้อผิดพลาด", "error");
    }
  };

  const handlePdf = async () => {
    try {
      await exportDocumentPdf(getEls(), doc.doc_number, setProgress);
      setProgress(null);
    } catch (err: any) {
      setProgress(null);
      Swal.fire("ไม่สามารถดาวน์โหลดได้", err?.message || "เกิดข้อผิดพลาด", "error");
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-4 space-y-4">
      <div className="max-w-[794px] mx-auto flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-3.5">
        <div>
          <p className="text-sm font-bold text-slate-900">
            เอกสารเลขที่: {doc.doc_number}
          </p>
          <p className="text-xs text-slate-500">
            ออกโดย: {doc.issuer_snapshot?.business_name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePng}
            disabled={!!progress}
            className="gap-1.5"
          >
            <ImageDown className="w-4 h-4" />
            ดาวน์โหลด PNG
          </Button>
          <Button
            size="sm"
            onClick={handlePdf}
            disabled={!!progress}
            className="gap-1.5 bg-slate-900 text-white"
          >
            <FileDown className="w-4 h-4" />
            ดาวน์โหลด PDF
          </Button>
        </div>
      </div>

      {progress && (
        <div className="max-w-[794px] mx-auto bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{progress.message}</span>
        </div>
      )}

      <div className="max-w-5xl mx-auto pb-8">
        <DocumentPreviewViewport
          pageCount={paginateDocumentItems(totals.items).length}
        >
          <DocumentPaper
            docType={doc.doc_type}
            docNumber={doc.doc_number}
            projectName={doc.project_name}
            issueDate={doc.issue_date}
            dueDate={doc.due_date}
            templateId={doc.template_id}
            themeColor={doc.theme_color}
            issuer={doc.issuer_snapshot}
            customer={doc.customer_snapshot}
            signature={doc.signature_snapshot}
            totals={totals}
            vatMode={doc.vat_mode}
            vatRate={Number(doc.vat_rate || 0)}
            whtRate={Number(doc.wht_rate || 0)}
            notes={doc.notes}
            terms={doc.terms}
            pageRefs={pageRefs}
          />
        </DocumentPreviewViewport>
      </div>
    </div>
  );
}
