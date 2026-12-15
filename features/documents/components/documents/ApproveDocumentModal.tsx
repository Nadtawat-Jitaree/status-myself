"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { calculateDocumentTotals } from "@/features/documents/lib/documents/calculator";
import { DOC_TYPE_META, type DocumentRecord } from "@/features/documents/lib/documents/types";
import { getDocumentByIdAction } from "@/features/documents/actions/documents";
import { DocumentPaper } from "./DocumentPaper";
import { DocumentPreviewViewport } from "./DocumentPreviewViewport";
import { paginateDocumentItems } from "@/features/documents/lib/documents/pagination";

interface ApproveDocumentModalProps {
  open: boolean;
  doc: DocumentRecord | null;
  actionLabel: string;
  targetStatus: string;
  isConfirming: boolean;
  onClose: () => void;
  onConfirm: (doc: DocumentRecord, targetStatus: string) => void;
}

export function ApproveDocumentModal({
  open,
  doc,
  actionLabel,
  targetStatus,
  isConfirming,
  onClose,
  onConfirm,
}: ApproveDocumentModalProps) {
  const [loadedDoc, setLoadedDoc] = useState<DocumentRecord | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !doc) {
      setLoadedDoc(null);
      return;
    }

    // ถ้ามี items อยู่แล้ว (เช่น มาจากหน้า Editor) ใช้ได้ทันทีไม่ต้องดึงใหม่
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
  const targetStatusLabel =
    meta.statuses.find((s) => s.value === targetStatus)?.label || targetStatus;

  return createPortal(
    <div className="fixed inset-0 z-50 m-0 bg-black/60 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 shrink-0">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>
                ตรวจสอบเอกสารก่อนยืนยัน: {doc.doc_number}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              จะเปลี่ยนสถานะเป็น <span className="font-semibold text-emerald-700">&ldquo;{targetStatusLabel}&rdquo;</span>
            </p>
          </div>
          <button
            type="button"
            disabled={isConfirming}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Document Preview */}
        <div className="flex-1 overflow-auto bg-slate-100 p-4 sm:p-6">
          {isLoadingDoc || !activeDoc || !totals ? (
            <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-xs font-medium">กำลังโหลดตัวอย่างเอกสาร...</span>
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
              />
            </DocumentPreviewViewport>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-200 bg-white shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isConfirming}
            onClick={onClose}
          >
            ยกเลิก
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isConfirming || isLoadingDoc || !activeDoc}
            onClick={() => activeDoc && onConfirm(activeDoc, targetStatus)}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {isConfirming ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                กำลังยืนยัน...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                ยืนยัน{actionLabel}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
