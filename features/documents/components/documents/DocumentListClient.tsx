"use client";

import React, { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  FileText,
  Receipt,
  FileSpreadsheet,
  Trash2,
  ExternalLink,
  Settings,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  CheckCircle2,
  Layers,
  ArrowRightCircle,
  Download,
  FileDown,
  ImageDown,
  Eye,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { buildPaginationData } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import Swal from "@/lib/swal";
import {
  calculateDocumentTotals,
  formatCurrencyTHB,
} from "@/features/documents/lib/documents/calculator";
import {
  exportDocumentPdf,
  exportDocumentPngQueue,
  type ExportProgress,
} from "@/features/documents/lib/documents/exporter";
import {
  DOC_TYPE_META,
  type DocumentRecord,
  type DocumentType,
} from "@/features/documents/lib/documents/types";
import {
  convertDocumentAction,
  deleteDocumentAction,
  getDocumentByIdAction,
  updateDocumentStatusAction,
} from "@/features/documents/actions/documents";
import { ApproveDocumentModal } from "./ApproveDocumentModal";
import { DocumentPaper } from "./DocumentPaper";
import { ViewDocumentModal } from "./ViewDocumentModal";

interface DocumentListClientProps {
  initialDocs: DocumentRecord[];
}

const PAGE_SIZE = 20;

export function DocumentListClient({ initialDocs }: DocumentListClientProps) {
  const [docs, setDocs] = useState<DocumentRecord[]>(initialDocs);
  const [activeTab, setActiveTab] = useState<"all" | DocumentType>("all");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [navigatingId, setNavigatingId] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportDoc, setExportDoc] = useState<DocumentRecord | null>(null);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const exportPageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [approveModal, setApproveModal] = useState<{
    doc: DocumentRecord;
    targetStatus: string;
    label: string;
  } | null>(null);
  const [viewDoc, setViewDoc] = useState<DocumentRecord | null>(null);
  const [, startTransition] = useTransition();
  const router = useRouter();

  const exportTotals = useMemo(() => {
    if (!exportDoc) return null;
    return calculateDocumentTotals({
      items: exportDoc.items || [],
      discountType: exportDoc.discount_type,
      discountValue: Number(exportDoc.discount_value || 0),
      vatMode: exportDoc.vat_mode,
      vatRate: Number(exportDoc.vat_rate || 0),
      whtRate: Number(exportDoc.wht_rate || 0),
    });
  }, [exportDoc]);

  const handleExportRow = async (doc: DocumentRecord, format: "png" | "pdf") => {
    if (navigatingId || updatingStatusId || deletingId || convertingId || exportingId) return;
    setExportingId(doc.id);
    setExportProgress({
      current: 0,
      total: 1,
      message: `กำลังเตรียมข้อมูลเอกสาร ${doc.doc_number}...`,
    });

    try {
      const fullDoc = await getDocumentByIdAction(doc.id);
      if (!fullDoc) throw new Error("ไม่พบข้อมูลเอกสาร");

      exportPageRefs.current = [];
      setExportDoc(fullDoc);

      await new Promise((resolve) => setTimeout(resolve, 120));
      const els = exportPageRefs.current.filter(
        (el): el is HTMLDivElement => el !== null
      );
      if (els.length === 0) throw new Error("ไม่สามารถสร้างหน้าเอกสารได้");

      if (format === "png") {
        await exportDocumentPngQueue(els, fullDoc.doc_number, setExportProgress);
      } else {
        await exportDocumentPdf(els, fullDoc.doc_number, setExportProgress);
      }
    } catch (err: any) {
      Swal.fire("Export ไม่สำเร็จ", err?.message || "เกิดข้อผิดพลาด", "error");
    } finally {
      setExportProgress(null);
      setExportingId(null);
      setExportDoc(null);
    }
  };

  const handleOpenDoc = (id: string) => {
    if (navigatingId || updatingStatusId) return;
    setNavigatingId(id);
    router.push(`/system/documents/${id}`);
  };

  const getNextApproveAction = (doc: DocumentRecord) => {
    if (doc.doc_type === "quotation" && doc.status !== "accepted") {
      return { status: "accepted", label: "อนุมัติ" };
    }
    if (doc.doc_type === "billing_note" && doc.status === "draft") {
      return { status: "issued", label: "อนุมัติ" };
    }
    if (doc.doc_type === "receipt" && doc.status === "draft") {
      return { status: "issued", label: "อนุมัติ" };
    }
    return null;
  };

  const handleConvertRow = async (doc: DocumentRecord, targetType: DocumentType) => {
    if (navigatingId || updatingStatusId || deletingId || convertingId) return;
    setConvertingId(doc.id);
    try {
      const newDoc = await convertDocumentAction(doc.id, targetType);
      await Swal.fire({
        icon: "success",
        title: `สร้าง${DOC_TYPE_META[targetType].labelTh}สำเร็จ`,
        text: `เลขที่: ${newDoc.doc_number}`,
        timer: 1300,
        showConfirmButton: false,
      });
      router.push(`/system/documents/${newDoc.id}`);
    } catch (err: any) {
      Swal.fire("ไม่สามารถสร้างได้", err.message, "error");
      setConvertingId(null);
    }
  };

  const handleApproveRow = (doc: DocumentRecord, nextStatus: string, label: string) => {
    if (navigatingId || updatingStatusId) return;
    setApproveModal({ doc, targetStatus: nextStatus, label });
  };

  const handleConfirmApprove = async (doc: DocumentRecord, nextStatus: string) => {
    setUpdatingStatusId(doc.id);
    try {
      await updateDocumentStatusAction(doc.id, nextStatus);
      setDocs((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, status: nextStatus } : d))
      );
      setApproveModal(null);
      await Swal.fire({
        icon: "success",
        title: "อัปเดตสถานะเรียบร้อย",
        timer: 1300,
        showConfirmButton: false,
      });
      router.refresh();
    } catch (err: any) {
      Swal.fire("อัปเดตสถานะไม่สำเร็จ", err.message, "error");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const filtered = docs.filter((d) => {
    if (activeTab !== "all" && d.doc_type !== activeTab) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const custName = d.customer_snapshot?.name?.toLowerCase() || "";
      const projName = d.project_name?.toLowerCase() || "";
      return (
        d.doc_number.toLowerCase().includes(q) ||
        custName.includes(q) ||
        projName.includes(q)
      );
    }
    return true;
  });

  const pagination = buildPaginationData(currentPage, filtered.length, PAGE_SIZE);
  const paginatedDocs = filtered.slice(
    (pagination.currentPage - 1) * PAGE_SIZE,
    pagination.currentPage * PAGE_SIZE
  );

  const handleDelete = async (id: string, docNumber: string) => {
    if (navigatingId || updatingStatusId || deletingId) return;
    const res = await Swal.fire({
      title: `ลบเอกสาร ${docNumber}?`,
      text: "ไม่สามารถกู้คืนได้หลังลบ",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "ลบ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#e11d48",
    });
    if (!res.isConfirmed) return;

    setDeletingId(id);
    try {
      await deleteDocumentAction(id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
      router.refresh();
    } catch (err: any) {
      Swal.fire("ลบไม่สำเร็จ", err.message, "error");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            เอกสารธุรกิจ (ใบเสนอราคา / ใบวางบิล / ใบเสร็จ)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            สร้างเอกสารจาก Project, วาดลายเซ็น, และ Export เป็น PDF หรือ PNG
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/system/profile">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Settings className="w-4 h-4" />
              ตั้งค่าหัวเอกสาร / ร้านค้า
            </Button>
          </Link>
          <Link href="/system/documents/new?type=quotation">
            <Button size="sm" className="gap-1.5 bg-slate-900 text-white">
              <Plus className="w-4 h-4" />
              สร้างเอกสารใหม่
            </Button>
          </Link>
        </div>
      </div>

      {/* Quick Create Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          href="/system/documents/new?type=quotation"
          className="flex items-center gap-3 p-4 rounded-2xl border border-slate-200 bg-white hover:border-blue-400"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">ออกใบเสนอราคา</p>
            <p className="text-[11px] text-slate-500">Quotation</p>
          </div>
        </Link>

        <Link
          href="/system/documents/new?type=billing_note"
          className="flex items-center gap-3 p-4 rounded-2xl border border-slate-200 bg-white hover:border-amber-400"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">ออกใบวางบิล</p>
            <p className="text-[11px] text-slate-500">Billing Note / Invoice</p>
          </div>
        </Link>

        <Link
          href="/system/documents/new?type=receipt"
          className="flex items-center gap-3 p-4 rounded-2xl border border-slate-200 bg-white hover:border-emerald-400"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">ออกใบเสร็จรับเงิน</p>
            <p className="text-[11px] text-slate-500">Receipt</p>
          </div>
        </Link>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "all", label: "ทั้งหมด", icon: Layers },
            { key: "quotation", label: "ใบเสนอราคา", icon: FileText },
            { key: "billing_note", label: "ใบวางบิล", icon: FileSpreadsheet },
            { key: "receipt", label: "ใบเสร็จรับเงิน", icon: Receipt },
          ].map((tab) => {
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key as any);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeTab === tab.key
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="ค้นหาเลขที่เอกสาร หรือชื่อลูกค้า"
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      {/* Export Progress Bar */}
      {exportProgress && (
        <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{exportProgress.message}</span>
        </div>
      )}

      {/* Document Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            ยังไม่มีเอกสารในหมวดนี้
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left whitespace-nowrap">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">เลขที่เอกสาร</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">ประเภท</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">ลูกค้า</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">วันที่ออก</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">ยอดสุทธิ</th>
                  <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedDocs.map((doc) => {
                  const meta = DOC_TYPE_META[doc.doc_type];
                  const statusMeta = meta.statuses.find((s) => s.value === doc.status);
                  const approveAction = getNextApproveAction(doc);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        <button
                          type="button"
                          onClick={() => handleOpenDoc(doc.id)}
                          disabled={!!navigatingId || !!updatingStatusId || !!deletingId}
                          className="hover:underline text-left disabled:opacity-60"
                        >
                          {doc.doc_number}
                        </button>
                        {doc.project_name && (
                          <p className="text-[11px] font-normal text-slate-500 mt-0.5">
                            {doc.project_name}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{meta.labelTh}</td>
                      <td className="py-3 px-4 text-slate-800 font-medium">
                        {doc.customer_snapshot?.name || "-"}
                      </td>
                      <td className="py-3 px-4 text-slate-500">{doc.issue_date}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            statusMeta?.color || "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {statusMeta?.label || doc.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                        {formatCurrencyTHB(doc.net_payable)} ฿
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {doc.doc_type === "quotation" &&
                            doc.status === "accepted" &&
                            (doc.child_document?.doc_type === "billing_note" ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!!navigatingId || !!updatingStatusId || !!deletingId || !!convertingId}
                                onClick={() => handleOpenDoc(doc.child_document!.id)}
                                className="h-7 px-2 text-xs gap-1 text-blue-700 border-blue-200 bg-blue-50 hover:bg-blue-100"
                              >
                                {navigatingId === doc.child_document.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ArrowRightCircle className="w-3.5 h-3.5" />
                                )}
                                ดูใบวางบิล
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!!navigatingId || !!updatingStatusId || !!deletingId || !!convertingId}
                                onClick={() => handleConvertRow(doc, "billing_note")}
                                className="h-7 px-2 text-xs gap-1 text-blue-700 border-blue-200 hover:bg-blue-50"
                              >
                                {convertingId === doc.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ArrowRightCircle className="w-3.5 h-3.5" />
                                )}
                                สร้างใบวางบิล
                              </Button>
                            ))}

                          {doc.doc_type === "billing_note" &&
                            doc.status !== "draft" &&
                            doc.status !== "void" &&
                            (doc.child_document?.doc_type === "receipt" ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!!navigatingId || !!updatingStatusId || !!deletingId || !!convertingId}
                                onClick={() => handleOpenDoc(doc.child_document!.id)}
                                className="h-7 px-2 text-xs gap-1 text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100"
                              >
                                {navigatingId === doc.child_document.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ArrowRightCircle className="w-3.5 h-3.5" />
                                )}
                                ดูใบเสร็จรับเงิน
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!!navigatingId || !!updatingStatusId || !!deletingId || !!convertingId}
                                onClick={() => handleConvertRow(doc, "receipt")}
                                className="h-7 px-2 text-xs gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              >
                                {convertingId === doc.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ArrowRightCircle className="w-3.5 h-3.5" />
                                )}
                                สร้างใบเสร็จรับเงิน
                              </Button>
                            ))}

                          {approveAction && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!!navigatingId || !!updatingStatusId || !!deletingId}
                              onClick={() =>
                                handleApproveRow(doc, approveAction.status, approveAction.label)
                              }
                              className="h-7 px-2 text-xs gap-1 text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100"
                            >
                              {updatingStatusId === doc.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              {approveAction.label}
                            </Button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={
                                  !!navigatingId ||
                                  !!updatingStatusId ||
                                  !!deletingId ||
                                  !!convertingId ||
                                  !!exportingId
                                }
                                className="h-7 px-2 text-xs gap-1"
                              >
                                {exportingId === doc.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                                Export
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => handleExportRow(doc, "png")}
                                className="text-xs gap-2 cursor-pointer"
                              >
                                <ImageDown className="w-3.5 h-3.5" />
                                Export PNG (ทีละหน้า)
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => handleExportRow(doc, "pdf")}
                                className="text-xs gap-2 cursor-pointer"
                              >
                                <FileDown className="w-3.5 h-3.5" />
                                Export PDF
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!!navigatingId || !!updatingStatusId || !!deletingId || !!exportingId}
                                className="h-7 px-2 text-xs gap-1"
                              >
                                {navigatingId === doc.id ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    กำลังเปิด...
                                  </>
                                ) : (
                                  <>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    เปิด
                                  </>
                                )}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => setViewDoc(doc)}
                                className="text-xs gap-2 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                ดูเอกสาร
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => handleOpenDoc(doc.id)}
                                className="text-xs gap-2 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                แก้ไขเอกสาร
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!!navigatingId || !!updatingStatusId || !!deletingId}
                            onClick={() => handleDelete(doc.id, doc.doc_number)}
                            className="h-7 px-2 text-xs text-rose-600 hover:bg-rose-50"
                          >
                            {deletingId === doc.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination (รูปแบบ UX/UI เดียวกับ BoardPagination) */}
      {pagination.totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200/60">
          <div className="text-xs text-slate-500 font-medium order-2 sm:order-1">
            แสดง <span className="font-semibold text-slate-700">{pagination.startIndex}</span> -{" "}
            <span className="font-semibold text-slate-700">{pagination.endIndex}</span> จากทั้งหมด{" "}
            <span className="font-semibold text-slate-700">{pagination.totalCount}</span> รายการ
          </div>

          <nav
            aria-label="Pagination"
            className="flex items-center justify-center gap-1.5 order-1 sm:order-2"
          >
            {pagination.totalPages > 5 && (
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={!pagination.hasPrevPage}
                className={cn(
                  "p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50 hidden sm:flex items-center justify-center",
                  !pagination.hasPrevPage && "pointer-events-none opacity-30"
                )}
                title="หน้าแรก"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setCurrentPage(pagination.prevPage || 1)}
              disabled={!pagination.hasPrevPage}
              className={cn(
                "p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center",
                !pagination.hasPrevPage && "pointer-events-none opacity-30"
              )}
              title="หน้าก่อนหน้า"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1">
              {pagination.items.map((item) => {
                if (item.type === "ellipsis") {
                  return (
                    <span
                      key={item.key}
                      className="w-8 h-9 flex items-center justify-center text-slate-400 text-xs select-none"
                    >
                      •••
                    </span>
                  );
                }

                const pageNum = item.page!;
                const isActive = pagination.currentPage === pageNum;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "min-w-9 h-9 px-2 flex items-center justify-center rounded-xl text-xs font-semibold",
                      isActive
                        ? "bg-slate-900 text-white pointer-events-none"
                        : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300"
                    )}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setCurrentPage(pagination.nextPage || pagination.totalPages)}
              disabled={!pagination.hasNextPage}
              className={cn(
                "p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center",
                !pagination.hasNextPage && "pointer-events-none opacity-30"
              )}
              title="หน้าถัดไป"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {pagination.totalPages > 5 && (
              <button
                type="button"
                onClick={() => setCurrentPage(pagination.totalPages)}
                disabled={!pagination.hasNextPage}
                className={cn(
                  "p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50 hidden sm:flex items-center justify-center",
                  !pagination.hasNextPage && "pointer-events-none opacity-30"
                )}
                title="หน้าสุดท้าย"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            )}
          </nav>
        </div>
      )}

      <ApproveDocumentModal
        open={!!approveModal}
        doc={approveModal?.doc || null}
        actionLabel={approveModal?.label || "อนุมัติ"}
        targetStatus={approveModal?.targetStatus || ""}
        isConfirming={!!updatingStatusId}
        onClose={() => setApproveModal(null)}
        onConfirm={handleConfirmApprove}
      />

      <ViewDocumentModal
        open={!!viewDoc}
        doc={viewDoc}
        onClose={() => setViewDoc(null)}
        onEdit={(id) => handleOpenDoc(id)}
      />

      {/* Off-screen A4 renderer สำหรับ Export PNG/PDF จากหน้ารายการ */}
      {exportDoc && exportTotals && (
        <div
          aria-hidden="true"
          className="fixed left-[-99999px] top-0 pointer-events-none"
        >
          <DocumentPaper
            docType={exportDoc.doc_type}
            docNumber={exportDoc.doc_number}
            projectName={exportDoc.project_name}
            issueDate={exportDoc.issue_date}
            dueDate={exportDoc.due_date}
            templateId={exportDoc.template_id}
            themeColor={exportDoc.theme_color}
            issuer={exportDoc.issuer_snapshot}
            customer={exportDoc.customer_snapshot}
            signature={exportDoc.signature_snapshot}
            totals={exportTotals}
            vatMode={exportDoc.vat_mode}
            vatRate={Number(exportDoc.vat_rate || 0)}
            whtRate={Number(exportDoc.wht_rate || 0)}
            notes={exportDoc.notes}
            terms={exportDoc.terms}
            pageRefs={exportPageRefs}
          />
        </div>
      )}
    </div>
  );
}
