"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Eye,
  FileDown,
  ImageDown,
  Loader2,
  Pencil,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Swal from "@/lib/swal";
import { calculateDocumentTotals } from "@/features/documents/lib/documents/calculator";
import {
  exportDocumentPdf,
  exportDocumentPngQueue,
  type ExportProgress,
} from "@/features/documents/lib/documents/exporter";
import { DOC_TYPE_META, type DocumentRecord } from "@/features/documents/lib/documents/types";
import { getDocumentByIdAction } from "@/features/documents/actions/documents";
import { DocumentPaper } from "./DocumentPaper";
import { DocumentPreviewViewport } from "./DocumentPreviewViewport";
import { paginateDocumentItems } from "@/features/documents/lib/documents/pagination";

interface ViewDocumentModalProps {
  open: boolean;
  doc: DocumentRecord | null;
  onClose: () => void;
  onEdit: (id: string) => void;
}

export function ViewDocumentModal({
  open,
  doc,
  onClose,
  onEdit,
}: ViewDocumentModalProps) {
  const [mounted, setMounted] = useState(false);
  const [loadedDoc, setLoadedDoc] = useState<DocumentRecord | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(
    null
  );
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !doc) {
      setLoadedDoc(null);
      return;
    }

    if (doc.items) {
      setLoadedDoc(doc);
      return;
    }

    let cancelled = false;
    setIsLoadingDoc(true);
    getDocumentByIdAction(doc.id)
      .then((fullDoc) => {
        if (!cancelled) setLoadedDoc(fullDoc || doc);
      })
      .catch(() => {
        if (!cancelled) setLoadedDoc(doc);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingDoc(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, doc]);

  const activeDoc = loadedDoc || doc;

  const totals = useMemo(() => {
    if (!activeDoc) return null;
    return calculateDocumentTotals({
      items: activeDoc.items || [],
      discountType: activeDoc.discount_type,
      discountValue: Number(activeDoc.discount_value || 0),
      vatMode: activeDoc.vat_mode,
      vatRate: Number(activeDoc.vat_rate || 0),
      whtRate: Number(activeDoc.wht_rate || 0),
    });
  }, [activeDoc]);

  if (!open || !doc || !mounted) return null;

  const meta = DOC_TYPE_META[doc.doc_type];
  const statusMeta = meta.statuses.find((s) => s.value === doc.status);

  const getEls = () =>
    pageRefs.current.filter((el): el is HTMLDivElement => el !== null);

  const handleExport = async (format: "png" | "pdf") => {
    const els = getEls();
    if (els.length === 0 || !activeDoc) return;
    try {
      if (format === "png") {
        await exportDocumentPngQueue(els, activeDoc.doc_number, setExportProgress);
      } else {
        await exportDocumentPdf(els, activeDoc.doc_number, setExportProgress);
      }
    } catch (err: any) {
      Swal.fire("Export ไม่สำเร็จ", err?.message || "เกิดข้อผิดพลาด", "error");
    } finally {
      setExportProgress(null);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 m-0 bg-black/60 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <Eye className="w-5 h-5 text-slate-700" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {meta.labelTh}: {doc.doc_number}
                </h3>
                <span
                  className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    statusMeta?.color || "bg-slate-100 text-slate-700"
                  }`}
                >
                  {statusMeta?.label || doc.status}
                </span>
              </div>
              {doc.project_name && (
                <p className="text-xs text-slate-500">{doc.project_name}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoadingDoc || !!exportProgress}
              onClick={() => handleExport("png")}
              className="h-8 text-xs gap-1.5"
            >
              <ImageDown className="w-3.5 h-3.5" />
              PNG
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoadingDoc || !!exportProgress}
              onClick={() => handleExport("pdf")}
              className="h-8 text-xs gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5" />
              PDF
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!!exportProgress}
              onClick={() => {
                onClose();
                onEdit(doc.id);
              }}
              className="h-8 text-xs gap-1.5 bg-slate-900 text-white hover:bg-slate-800"
            >
              <Pencil className="w-3.5 h-3.5" />
              แก้ไขเอกสาร
            </Button>
            <button
              type="button"
              disabled={!!exportProgress}
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {exportProgress && (
          <div className="bg-blue-50 border-b border-blue-200 text-blue-800 px-5 py-2 text-xs font-semibold flex items-center gap-2 shrink-0">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{exportProgress.message}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-auto bg-slate-100 p-4 sm:p-6">
          {isLoadingDoc || !activeDoc || !totals ? (
            <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-xs font-medium">กำลังโหลดเอกสาร...</span>
            </div>
          ) : (
            <DocumentPreviewViewport
              pageCount={paginateDocumentItems(totals.items).length}
            >
              <DocumentPaper
                docType={activeDoc.doc_type}
                docNumber={activeDoc.doc_number}
                projectName={activeDoc.project_name}
                issueDate={activeDoc.issue_date}
                dueDate={activeDoc.due_date}
                templateId={activeDoc.template_id}
                themeColor={activeDoc.theme_color}
                issuer={activeDoc.issuer_snapshot}
                customer={activeDoc.customer_snapshot}
                signature={activeDoc.signature_snapshot}
                totals={totals}
                vatMode={activeDoc.vat_mode}
                vatRate={Number(activeDoc.vat_rate || 0)}
                whtRate={Number(activeDoc.wht_rate || 0)}
                notes={activeDoc.notes}
                terms={activeDoc.terms}
                pageRefs={pageRefs}
              />
            </DocumentPreviewViewport>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
