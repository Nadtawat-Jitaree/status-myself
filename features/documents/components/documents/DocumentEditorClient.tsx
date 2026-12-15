"use client";

import React, { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Save,
  FileDown,
  ImageDown,
  Plus,
  Trash2,
  FolderKanban,
  ArrowRightCircle,
  Share2,
  PenTool,
  ArrowLeft,
  Loader2,
  UserPlus,
  Palette,
  User,
  Package,
  Calculator,
  Briefcase,
  FileText,
  FileSpreadsheet,
  Receipt,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Swal from "@/lib/swal";
import { calculateDocumentTotals, formatCurrencyTHB } from "@/features/documents/lib/documents/calculator";
import { exportDocumentPdf, exportDocumentPngQueue, type ExportProgress } from "@/features/documents/lib/documents/exporter";
import {
  DOC_TYPE_META,
  type CustomerRecord,
  type CustomerSnapshot,
  type DiscountType,
  type DocumentItemInput,
  type DocumentRecord,
  type DocumentType,
  type IssuerSnapshot,
  type SignatureSnapshot,
  type TemplateId,
  type VatMode,
} from "@/features/documents/lib/documents/types";
import type { ProfileRecord } from "@/features/profile/actions/profile";
import {
  convertDocumentAction,
  saveDocumentAction,
  toggleShareDocumentAction,
  updateDocumentStatusAction,
  upsertCustomerAction,
} from "@/features/documents/actions/documents";
import { DocumentPaper } from "./DocumentPaper";
import { DocumentPreviewViewport } from "./DocumentPreviewViewport";
import { SignaturePad } from "./SignaturePad";
import { ApproveDocumentModal } from "./ApproveDocumentModal";
import { paginateDocumentItems } from "@/features/documents/lib/documents/pagination";

interface ProjectWithTasks {
  id: string;
  name: string;
  status: string;
  tasks: Array<{
    id: string;
    title: string;
    description: string | null;
    status: string;
  }>;
}

interface DocumentEditorClientProps {
  profile: ProfileRecord | null;
  initialDoc?: DocumentRecord | null;
  initialCustomers: CustomerRecord[];
  projects: ProjectWithTasks[];
  defaultDocType?: DocumentType;
}

const THEME_COLORS = [
  { label: "Slate", value: "#0f172a" },
  { label: "Royal Blue", value: "#1d4ed8" },
  { label: "Emerald", value: "#047857" },
  { label: "Indigo", value: "#4338ca" },
  { label: "Amber", value: "#b45309" },
  { label: "Rose", value: "#be123c" },
];

export function DocumentEditorClient({
  profile,
  initialDoc,
  initialCustomers,
  projects,
  defaultDocType = "quotation",
}: DocumentEditorClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isSavingDoc, setIsSavingDoc] = useState(false);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [isNavigatingBack, setIsNavigatingBack] = useState(false);
  const [approveModal, setApproveModal] = useState<{
    targetStatus: string;
    label: string;
  } | null>(null);
  const exportPageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [activeSection, setActiveSection] = useState<
    "settings" | "customer" | "items" | "summary"
  >("settings");

  const [docId, setDocId] = useState<string | undefined>(initialDoc?.id);
  const [childDoc, setChildDoc] = useState(initialDoc?.child_document || null);
  const [docType, setDocType] = useState<DocumentType>(
    initialDoc?.doc_type || defaultDocType
  );
  const [docNumber, setDocNumber] = useState(initialDoc?.doc_number || "");
  const [status, setStatus] = useState(initialDoc?.status || "draft");
  const [issueDate, setIssueDate] = useState(
    initialDoc?.issue_date || new Date().toISOString().slice(0, 10)
  );
  const [dueDate, setDueDate] = useState(initialDoc?.due_date || "");
  const [projectId, setProjectId] = useState<string>(initialDoc?.project_id || "");
  const [projectName, setProjectName] = useState<string>(initialDoc?.project_name || "");
  const [templateId, setTemplateId] = useState<TemplateId>(
    initialDoc?.template_id || "standard"
  );
  const [themeColor, setThemeColor] = useState(
    initialDoc?.theme_color ||
      DOC_TYPE_META[initialDoc?.doc_type || defaultDocType].defaultColor
  );

  // Issuer Snapshot (pre-filled from Profile if new)
  const [issuer, setIssuer] = useState<IssuerSnapshot>(() => {
    if (initialDoc?.issuer_snapshot?.business_name) {
      return initialDoc.issuer_snapshot;
    }
    return {
      entity_type: profile?.entity_type === "company" ? "company" : "individual",
      business_name:
        profile?.business_name || profile?.display_name || profile?.username || "",
      branch_name: profile?.branch_name || "",
      tax_id: profile?.tax_id || "",
      is_vat_registered: Boolean(profile?.is_vat_registered),
      phone: profile?.business_phone || profile?.tel || "",
      email: profile?.business_email || "",
      address: profile?.business_address || profile?.address || "",
      logo_url: profile?.business_logo_url || "",
      bank_info: profile?.bank_info || {},
    };
  });

  // Customers
  const [customers, setCustomers] = useState<CustomerRecord[]>(initialCustomers);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    initialDoc?.customer_id || ""
  );
  const [customer, setCustomer] = useState<CustomerSnapshot>(
    initialDoc?.customer_snapshot || {
      entity_type: "individual",
      name: "",
      branch_name: "",
      tax_id: "",
      address: "",
      phone: "",
      email: "",
      contact_person: "",
    }
  );

  // Line Items
  const [items, setItems] = useState<DocumentItemInput[]>(
    initialDoc?.items && initialDoc.items.length > 0
      ? initialDoc.items.map((it, idx) => ({
          task_id: it.task_id || null,
          sort_order: idx,
          name: it.name,
          description: it.description || "",
          quantity: Number(it.quantity),
          unit: it.unit || "งาน",
          unit_price: Number(it.unit_price),
          discount_type: it.discount_type || "amount",
          discount_value: Number(it.discount_value || 0),
          is_vat_exempt: Boolean(it.is_vat_exempt),
        }))
      : [
          {
            sort_order: 0,
            name: "",
            description: "",
            quantity: 1,
            unit: "งาน",
            unit_price: 0,
            discount_type: "amount",
            discount_value: 0,
          },
        ]
  );

  // Totals settings
  const [discountType, setDiscountType] = useState<DiscountType>(
    initialDoc?.discount_type || "amount"
  );
  const [discountValue, setDiscountValue] = useState<number>(
    Number(initialDoc?.discount_value || 0)
  );
  const [vatMode, setVatMode] = useState<VatMode>(
    initialDoc?.vat_mode || (profile?.is_vat_registered ? "exclude" : "none")
  );
  const [vatRate, setVatRate] = useState<number>(
    Number(initialDoc?.vat_rate ?? profile?.default_vat_rate ?? 7)
  );
  const [whtRate, setWhtRate] = useState<number>(
    Number(initialDoc?.wht_rate ?? profile?.default_wht_rate ?? 0)
  );

  // Signature & Notes
  const [signature, setSignature] = useState<SignatureSnapshot>(
    initialDoc?.signature_snapshot || {
      issuer_signature_url: profile?.signature_url || null,
      issuer_name: profile?.signer_name || profile?.display_name || "",
      issuer_position: profile?.signer_position || "",
      issuer_signed_date: "",
      receiver_name: "",
      receiver_position: "",
      receiver_signed_date: "",
    }
  );
  const [showSignPad, setShowSignPad] = useState(false);
  const [notes, setNotes] = useState(
    initialDoc?.notes ?? profile?.default_notes ?? ""
  );
  const [terms, setTerms] = useState(initialDoc?.terms || "");

  // Project Import Modal
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [importProjectId, setImportProjectId] = useState<string>(
    projects[0]?.id || ""
  );
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  const totals = useMemo(
    () =>
      calculateDocumentTotals({
        items,
        discountType,
        discountValue,
        vatMode,
        vatRate,
        whtRate,
      }),
    [items, discountType, discountValue, vatMode, vatRate, whtRate]
  );

  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setCustomer({
        entity_type: found.entity_type,
        name: found.name,
        branch_name: found.branch_name || "",
        tax_id: found.tax_id || "",
        address: found.address || "",
        phone: found.phone || "",
        email: found.email || "",
        contact_person: found.contact_person || "",
      });
    }
  };

  const handleSaveCustomerToBook = async () => {
    if (isSavingCustomer || isSavingDoc) return;
    if (!customer.name.trim()) {
      Swal.fire("กรุณากรอกชื่อลูกค้า", "", "warning");
      return;
    }
    setIsSavingCustomer(true);
    try {
      const saved = await upsertCustomerAction({
        id: selectedCustomerId || undefined,
        ...customer,
      });
      setCustomers((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        return exists
          ? prev.map((c) => (c.id === saved.id ? saved : c))
          : [...prev, saved];
      });
      setSelectedCustomerId(saved.id);
      Swal.fire({
        icon: "success",
        title: "บันทึกรายชื่อลูกค้าแล้ว",
        timer: 1300,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("ผิดพลาด", err.message, "error");
    } finally {
      setIsSavingCustomer(false);
    }
  };

  const handleImportTasksFromProject = () => {
    const proj = projects.find((p) => p.id === importProjectId);
    if (!proj) return;
    const tasksToAdd = proj.tasks.filter((t) => selectedTaskIds.includes(t.id));
    if (tasksToAdd.length === 0) {
      Swal.fire("กรุณาเลือกอย่างน้อย 1 งาน", "", "warning");
      return;
    }

    setProjectId(proj.id);
    setProjectName(proj.name);
    setItems((prev) => {
      const cleaned = prev.filter((i) => i.name.trim() !== "" || i.unit_price > 0);
      const newRows: DocumentItemInput[] = tasksToAdd.map((t, idx) => ({
        task_id: t.id,
        sort_order: cleaned.length + idx,
        name: t.title,
        description: t.description || "",
        quantity: 1,
        unit: "งาน",
        unit_price: 0,
        discount_type: "amount",
        discount_value: 0,
      }));
      return [...cleaned, ...newRows];
    });

    setShowProjectModal(false);
    setSelectedTaskIds([]);
  };

  const handleSave = async () => {
    if (isSavingDoc || isPending) return;

    if (!projectName.trim()) {
      setActiveSection("settings");
      Swal.fire(
        "กรุณากรอกชื่องาน / โปรเจกต์",
        "ชื่องาน / โปรเจกต์ เป็นช่องที่จำเป็นต้องกรอก",
        "warning"
      );
      return;
    }

    if (!issueDate) {
      setActiveSection("settings");
      Swal.fire("กรุณาระบุวันที่ออกเอกสาร", "วันที่ออกเอกสารเป็นช่องที่จำเป็นต้องกรอก", "warning");
      return;
    }

    if (!customer.name.trim()) {
      setActiveSection("customer");
      Swal.fire("กรุณากรอกชื่อลูกค้า", "ชื่อลูกค้า / ชื่อบริษัท เป็นช่องที่จำเป็นต้องกรอก", "warning");
      return;
    }

    if (items.length === 0) {
      setActiveSection("items");
      Swal.fire("กรุณาเพิ่มรายการอย่างน้อย 1 รายการ", "", "warning");
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.name.trim()) {
        setActiveSection("items");
        Swal.fire("กรุณากรอกชื่อรายการ", `กรุณาระบุชื่อรายการในรายการที่ ${i + 1}`, "warning");
        return;
      }
      if (!(Number(it.quantity) > 0)) {
        setActiveSection("items");
        Swal.fire("กรุณาระบุจำนวน", `จำนวนในรายการที่ ${i + 1} ต้องมากกว่า 0`, "warning");
        return;
      }
      if (it.unit_price === undefined || it.unit_price === null || Number(it.unit_price) < 0 || Number.isNaN(Number(it.unit_price))) {
        setActiveSection("items");
        Swal.fire("กรุณาระบุราคา/หน่วย", `ราคา/หน่วยในรายการที่ ${i + 1} ไม่ถูกต้อง`, "warning");
        return;
      }
    }

    setIsSavingDoc(true);
    try {
      const saved = await saveDocumentAction({
        id: docId,
        doc_type: docType,
        doc_number: docNumber || undefined,
        status,
        issue_date: issueDate,
        due_date: dueDate || null,
        project_id: projectId || null,
        project_name: projectName || null,
        customer_id: selectedCustomerId || null,
        parent_document_id: initialDoc?.parent_document_id || null,
        template_id: templateId,
        theme_color: themeColor,
        issuer_snapshot: issuer,
        customer_snapshot: customer,
        signature_snapshot: signature,
        discount_type: discountType,
        discount_value: discountValue,
        vat_mode: vatMode,
        vat_rate: vatRate,
        wht_rate: whtRate,
        notes,
        terms,
        items,
      });

      setDocId(saved.id);
      setDocNumber(saved.doc_number);
      setProjectId(saved.project_id || "");
      setProjectName(saved.project_name ?? projectName.trim());

      await Swal.fire({
        icon: "success",
        title: "บันทึกเอกสารเรียบร้อย",
        text: `เลขที่เอกสาร: ${saved.doc_number}`,
        timer: 1500,
        showConfirmButton: false,
      });

      if (!docId) {
        router.replace(`/system/documents/${saved.id}`);
      } else {
        router.refresh();
      }
    } catch (err: any) {
      Swal.fire("บันทึกไม่สำเร็จ", err.message, "error");
    } finally {
      setIsSavingDoc(false);
    }
  };

  const handleConvert = async (targetType: DocumentType) => {
    if (!docId) return;
    setIsSavingDoc(true);
    try {
      const newDoc = await convertDocumentAction(docId, targetType);
      setChildDoc({
        id: newDoc.id,
        doc_type: newDoc.doc_type,
        doc_number: newDoc.doc_number,
      });
      await Swal.fire({
        icon: "success",
        title: `สร้าง${DOC_TYPE_META[targetType].labelTh}สำเร็จ`,
        text: `เลขที่: ${newDoc.doc_number}`,
        timer: 1500,
        showConfirmButton: false,
      });
      router.push(`/system/documents/${newDoc.id}`);
    } catch (err: any) {
      Swal.fire("ไม่สามารถสร้างได้", err.message, "error");
    } finally {
      setIsSavingDoc(false);
    }
  };

  const handleShare = async () => {
    if (!docId) {
      Swal.fire("กรุณาบันทึกเอกสารก่อนแชร์", "", "info");
      return;
    }
    try {
      const res = await toggleShareDocumentAction(docId, true);
      const url = `${window.location.origin}/share/document/${res.share_token}`;
      await navigator.clipboard?.writeText(url);
      Swal.fire({
        icon: "success",
        title: "คัดลอกลิงก์แชร์แล้ว",
        text: url,
      });
    } catch (err: any) {
      Swal.fire("ผิดพลาด", err.message, "error");
    }
  };

  const handleQuickStatusUpdate = (newStatus: string, label: string) => {
    if (!docId || isLocked) return;
    setApproveModal({ targetStatus: newStatus, label });
  };

  const handleConfirmApprove = async (_doc: DocumentRecord, newStatus: string) => {
    if (!docId) return;
    setIsSavingDoc(true);
    try {
      await updateDocumentStatusAction(docId, newStatus);
      setStatus(newStatus);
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
      setIsSavingDoc(false);
    }
  };

  const getExportElements = () =>
    exportPageRefs.current.filter((el): el is HTMLDivElement => el !== null);

  const handleExportPngQueue = async () => {
    const els = getExportElements();
    if (els.length === 0) return;
    try {
      await exportDocumentPngQueue(els, docNumber || docType, setExportProgress);
      setExportProgress(null);
    } catch (err: any) {
      setExportProgress(null);
      Swal.fire("Export PNG ไม่สำเร็จ", err?.message || "เกิดข้อผิดพลาด", "error");
    }
  };

  const handleExportPdf = async () => {
    const els = getExportElements();
    if (els.length === 0) return;
    try {
      await exportDocumentPdf(els, docNumber || docType, setExportProgress);
      setExportProgress(null);
    } catch (err: any) {
      setExportProgress(null);
      Swal.fire("Export PDF ไม่สำเร็จ", err?.message || "เกิดข้อผิดพลาด", "error");
    }
  };

  const meta = DOC_TYPE_META[docType];
  const isLocked =
    isSavingDoc || isPending || isSavingCustomer || isNavigatingBack || !!exportProgress;

  return (
    <div
      className={`max-w-[1500px] mx-auto pb-12 space-y-4 ${
        isLocked ? "cursor-not-allowed" : ""
      }`}
    >
      {/* Top Action Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-3.5 ${
          isLocked ? "pointer-events-none opacity-80" : ""
        }`}
      >
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLocked}
            onClick={() => {
              setIsNavigatingBack(true);
              router.push("/system/documents");
            }}
            className="gap-1.5"
          >
            {isNavigatingBack ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                กำลังกลับ...
              </>
            ) : (
              <>
                <ArrowLeft className="w-4 h-4" />
                กลับรายการ
              </>
            )}
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-900">
                {docId ? `แก้ไข${meta.labelTh}` : `สร้าง${meta.labelTh}ใหม่`}
              </h1>
              {docId && (
                <span
                  className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    meta.statuses.find((s) => s.value === status)?.color ||
                    "bg-slate-100 text-slate-700"
                  }`}
                >
                  {meta.statuses.find((s) => s.value === status)?.label || status}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {docNumber ? `เลขที่: ${docNumber}` : "ระบบจะรันเลขที่เอกสารอัตโนมัติเมื่อบันทึก"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {docId && docType === "quotation" && status !== "accepted" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLocked}
              onClick={() => handleQuickStatusUpdate("accepted", "อนุมัติใบเสนอราคา")}
              className="gap-1.5 text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4" />
              อนุมัติเอกสาร
            </Button>
          )}
          {docId && docType === "billing_note" && status === "draft" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLocked}
              onClick={() => handleQuickStatusUpdate("issued", "อนุมัติ / ออกใบวางบิล")}
              className="gap-1.5 text-blue-700 border-blue-300 bg-blue-50 hover:bg-blue-100"
            >
              <CheckCircle2 className="w-4 h-4" />
              อนุมัติใบวางบิล
            </Button>
          )}
          {docId &&
            docType === "billing_note" &&
            (status === "issued" || status === "partial_paid" || status === "overdue") && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLocked}
                onClick={() => handleQuickStatusUpdate("paid", "ยืนยันรับชำระแล้ว")}
                className="gap-1.5 text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
              >
                <CheckCircle2 className="w-4 h-4" />
                ยืนยันชำระแล้ว
              </Button>
            )}
          {docId && docType === "receipt" && status === "draft" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLocked}
              onClick={() => handleQuickStatusUpdate("issued", "อนุมัติ / ออกใบเสร็จ")}
              className="gap-1.5 text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4" />
              อนุมัติใบเสร็จ
            </Button>
          )}
          {docId && docType === "quotation" && status === "accepted" && (
            childDoc && childDoc.doc_type === "billing_note" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => router.push(`/system/documents/${childDoc.id}`)}
                className="gap-1.5 text-blue-700 border-blue-200 bg-blue-50/70 hover:bg-blue-100"
                title="สร้างใบวางบิลแล้ว (ลบใบวางบิลเดิมหากต้องการสร้างใหม่)"
              >
                <ArrowRightCircle className="w-4 h-4" />
                ดูใบวางบิล ({childDoc.doc_number})
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleConvert("billing_note")}
                disabled={isLocked}
                className="gap-1.5 text-blue-700 border-blue-200 hover:bg-blue-50"
              >
                <ArrowRightCircle className="w-4 h-4" />
                สร้างใบวางบิล
              </Button>
            )
          )}
          {docId && docType === "billing_note" && status !== "draft" && status !== "void" && (
            childDoc && childDoc.doc_type === "receipt" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => router.push(`/system/documents/${childDoc.id}`)}
                className="gap-1.5 text-emerald-700 border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100"
                title="สร้างใบเสร็จรับเงินแล้ว (ลบใบเสร็จเดิมหากต้องการสร้างใหม่)"
              >
                <ArrowRightCircle className="w-4 h-4" />
                ดูใบเสร็จรับเงิน ({childDoc.doc_number})
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleConvert("receipt")}
                disabled={isLocked}
                className="gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
              >
                <ArrowRightCircle className="w-4 h-4" />
                สร้างใบเสร็จรับเงิน
              </Button>
            )
          )}
          {docId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleShare}
              className="gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              แชร์ลิงก์
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportPngQueue}
            disabled={!!exportProgress}
            className="gap-1.5"
          >
            <ImageDown className="w-4 h-4" />
            Export PNG (ทีละหน้า)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportPdf}
            disabled={!!exportProgress}
            className="gap-1.5"
          >
            <FileDown className="w-4 h-4" />
            Export PDF
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={isLocked}
            className="gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
          >
            {isSavingDoc || isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {isSavingDoc || isPending ? "กำลังบันทึก..." : "บันทึกเอกสาร"}
          </Button>
        </div>
      </div>

      {/* Export Progress Bar */}
      {exportProgress && (
        <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{exportProgress.message}</span>
        </div>
      )}

      {/* Split Screen: Form Left + Preview Right */}
      <div
        className={`grid grid-cols-1 xl:grid-cols-12 gap-6 items-start ${
          isLocked ? "pointer-events-none opacity-70 select-none" : ""
        }`}
      >
        {/* LEFT FORM */}
        <div className="xl:col-span-5 space-y-4">
          {/* แถบเลือกหมวดหมู่ */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-2 bg-white border border-slate-200 rounded-2xl p-2">
            {[
              { id: "settings", label: "ตั้งค่าเอกสาร & เทมเพลต", icon: Palette },
              { id: "customer", label: "ข้อมูลลูกค้า (Customer)", icon: User },
              { id: "items", label: "รายการสินค้า / บริการ", icon: Package },
              { id: "summary", label: "สรุปยอด ภาษี & ลายเซ็น", icon: Calculator },
            ].map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id as any)}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-left border ${
                    isActive
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50/70 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </div>

          {/* 1. ประเภทเอกสาร & Template */}
          {activeSection === "settings" && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Palette className="w-4 h-4" />
                ตั้งค่าเอกสาร & เทมเพลต
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {(["quotation", "billing_note", "receipt"] as DocumentType[]).map((t) => {
                  const DocIcon =
                    t === "quotation"
                      ? FileText
                      : t === "billing_note"
                        ? FileSpreadsheet
                        : Receipt;
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={!!docId}
                      onClick={() => {
                        setDocType(t);
                        setThemeColor(DOC_TYPE_META[t].defaultColor);
                      }}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                        docType === t
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      } ${docId ? "opacity-70 cursor-not-allowed" : ""}`}
                    >
                      <DocIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{DOC_TYPE_META[t].labelTh}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1">
                <Label className="text-xs flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                  <span>ชื่องาน / โปรเจกต์ (เขียนเอง หรือดึงจาก Project)</span>
                  <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="เช่น ออกแบบและพัฒนาเว็บไซต์บริษัท"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">เลขที่เอกสาร (เว้นว่างเพื่อรันอัตโนมัติ)</Label>
                  <Input
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    placeholder="เช่น QT-202612-0001"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">สถานะ</Label>
                  <select
                    value={status}
                    disabled
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-slate-100 text-slate-600 px-3 text-xs cursor-not-allowed opacity-80"
                  >
                    {meta.statuses.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">
                    {meta.dateLabel} <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{meta.dueDateLabel}</Label>
                  <Input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <Label className="text-xs">รูปแบบ Template</Label>
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value as TemplateId)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="standard">Standard (มาตรฐาน)</option>
                    <option value="modern">Modern (แถบสีทันสมัย)</option>
                    <option value="minimal">Minimal (เรียบง่าย)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">สีธีมเอกสาร</Label>
                  <div className="flex items-center gap-1.5 h-9">
                    {THEME_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        title={c.label}
                        onClick={() => setThemeColor(c.value)}
                        style={{ backgroundColor: c.value }}
                        className={`w-6 h-6 rounded-full ${
                          themeColor === c.value
                            ? "ring-2 ring-offset-2 ring-slate-900 scale-110"
                            : "opacity-80 hover:opacity-100"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          )}

          {/* 2. ข้อมูลลูกค้า */}
          {activeSection === "customer" && (
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <User className="w-4 h-4" />
                ข้อมูลลูกค้า (Customer)
              </CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveCustomerToBook}
                disabled={isSavingCustomer || isLocked}
                className="h-7 text-xs gap-1"
              >
                {isSavingCustomer ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                {isSavingCustomer ? "กำลังบันทึก..." : "บันทึกลูกค้า"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {customers.length > 0 && (
                <div className="space-y-1">
                  <Label className="text-xs">เลือกจากรายชื่อที่บันทึกไว้</Label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="">-- กรอกข้อมูลใหม่ --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={customer.entity_type}
                  onChange={(e) =>
                    setCustomer({
                      ...customer,
                      entity_type: e.target.value as "individual" | "company",
                    })
                  }
                  className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="individual">บุคคลธรรมดา</option>
                  <option value="company">บริษัท / นิติบุคคล</option>
                </select>
                <Input
                  value={customer.tax_id || ""}
                  onChange={(e) => setCustomer({ ...customer, tax_id: e.target.value })}
                  placeholder="เลขผู้เสียภาษี"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">
                  ชื่อลูกค้า / ชื่อบริษัท <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={customer.name}
                  onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                  placeholder="ชื่อลูกค้า / ชื่อบริษัท"
                />
              </div>
              {customer.entity_type === "company" && (
                <Input
                  value={customer.branch_name || ""}
                  onChange={(e) =>
                    setCustomer({ ...customer, branch_name: e.target.value })
                  }
                  placeholder="สาขา (เช่น สำนักงานใหญ่)"
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <Input
                  value={customer.phone || ""}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                  placeholder="เบอร์โทร"
                />
                <Input
                  value={customer.contact_person || ""}
                  onChange={(e) =>
                    setCustomer({ ...customer, contact_person: e.target.value })
                  }
                  placeholder="ผู้ติดต่อ"
                />
              </div>
              <textarea
                rows={2}
                value={customer.address || ""}
                onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                placeholder="ที่อยู่ลูกค้า"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
              />
            </CardContent>
          </Card>
          )}

          {/* 3. รายการสินค้า / บริการ (ดึงจาก Project ได้) */}
          {activeSection === "items" && (
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Package className="w-4 h-4" />
                รายการสินค้า / บริการ
              </CardTitle>
              <div className="flex items-center gap-1.5">
                {projects.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowProjectModal(true)}
                    className="h-7 text-xs gap-1 text-purple-700 border-purple-200 hover:bg-purple-50"
                  >
                    <FolderKanban className="w-3.5 h-3.5" />
                    ดึงจาก Project
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      {
                        sort_order: prev.length,
                        name: "",
                        description: "",
                        quantity: 1,
                        unit: "งาน",
                        unit_price: 0,
                        discount_type: "amount",
                        discount_value: 0,
                      },
                    ])
                  }
                  className="h-7 text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มรายการ
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500">
                      รายการที่ {idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-500 hover:text-rose-700 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">
                      ชื่อรายการ / บริการ <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      value={item.name}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, name: e.target.value } : it
                          )
                        )
                      }
                      placeholder="ชื่อรายการ / บริการ"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={item.description || ""}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, description: e.target.value } : it
                        )
                      )
                    }
                    placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)"
                    className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs"
                  />
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <Label className="text-[10px]">
                        จำนวน <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="1"
                        value={item.quantity || ""}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? { ...it, quantity: Number(e.target.value) || 0 }
                                : it
                            )
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-[10px]">หน่วย</Label>
                      <Input
                        value={item.unit || ""}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, unit: e.target.value } : it
                            )
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-[10px]">
                        ราคา/หน่วย <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="0"
                        value={item.unit_price || ""}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? { ...it, unit_price: Number(e.target.value) || 0 }
                                : it
                            )
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-[10px]">ส่วนลด (บาท)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="0"
                        value={item.discount_value || ""}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? {
                                    ...it,
                                    discount_type: "amount",
                                    discount_value: Number(e.target.value) || 0,
                                  }
                                : it
                            )
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          )}

          {/* 4. ส่วนลด ภาษี & ลายเซ็น */}
          {activeSection === "summary" && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Calculator className="w-4 h-4" />
                สรุปยอด ภาษี & ลายเซ็น
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">ส่วนลดท้ายบิล</Label>
                  <div className="flex gap-1.5">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="0"
                      value={discountValue || ""}
                      onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                    />
                    <select
                      value={discountType}
                      onChange={(e) =>
                        setDiscountType(e.target.value as DiscountType)
                      }
                      className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="amount">บาท</option>
                      <option value="percent">%</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">ภาษีมูลค่าเพิ่ม (VAT)</Label>
                  <select
                    value={vatMode}
                    onChange={(e) => setVatMode(e.target.value as VatMode)}
                    className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="none">ไม่มี VAT</option>
                    <option value="exclude">VAT นอก (+{vatRate}%)</option>
                    <option value="include">รวม VAT ในยอดแล้ว ({vatRate}%)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">อัตรา VAT (%)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={vatRate || ""}
                    onChange={(e) => setVatRate(Number(e.target.value) || 0)}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">หัก ณ ที่จ่าย WHT (%)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={whtRate || ""}
                    onChange={(e) => setWhtRate(Number(e.target.value) || 0)}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-900 text-white p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-300">ยอดรวมทั้งสิ้น:</span>
                  <span className="font-bold">{formatCurrencyTHB(totals.grand_total)} บาท</span>
                </div>
                {whtRate > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>ยอดสุทธิที่ต้องชำระ:</span>
                    <span className="font-bold">{formatCurrencyTHB(totals.net_payable)} บาท</span>
                  </div>
                )}
              </div>

              {/* ลายเซ็น */}
              <div className="pt-2 border-t space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">ลายเซ็นผู้ออกเอกสาร</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSignPad(!showSignPad)}
                    className="h-7 text-xs gap-1"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    {showSignPad ? "ซ่อนกระดานวาด" : "วาดลายเซ็นใหม่"}
                  </Button>
                </div>
                {showSignPad && (
                  <SignaturePad
                    value={signature.issuer_signature_url}
                    onChange={(dataUrl) =>
                      setSignature((prev) => ({
                        ...prev,
                        issuer_signature_url: dataUrl,
                      }))
                    }
                  />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={signature.issuer_name || ""}
                    onChange={(e) =>
                      setSignature((prev) => ({
                        ...prev,
                        issuer_name: e.target.value,
                      }))
                    }
                    placeholder="ชื่อผู้ลงนาม"
                  />
                  <Input
                    value={signature.issuer_position || ""}
                    onChange={(e) =>
                      setSignature((prev) => ({
                        ...prev,
                        issuer_position: e.target.value,
                      }))
                    }
                    placeholder="ตำแหน่ง"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t">
                <Label className="text-xs">หมายเหตุ</Label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="หมายเหตุเพิ่มเติมท้ายเอกสาร"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">เงื่อนไข</Label>
                <textarea
                  rows={2}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  placeholder="เงื่อนไขการชำระเงิน / การส่งมอบ"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                />
              </div>
            </CardContent>
          </Card>
          )}
        </div>

        {/* RIGHT PREVIEW */}
        <div className="xl:col-span-7 bg-slate-100/80 border border-slate-200 rounded-2xl p-4">
          <DocumentPreviewViewport
            pageCount={paginateDocumentItems(totals.items).length}
          >
            <DocumentPaper
              docType={docType}
              docNumber={docNumber || "DRAFT"}
              projectName={projectName}
              issueDate={issueDate}
              dueDate={dueDate}
              templateId={templateId}
              themeColor={themeColor}
              issuer={issuer}
              customer={customer}
              signature={signature}
              totals={totals}
              vatMode={vatMode}
              vatRate={vatRate}
              whtRate={whtRate}
              notes={notes}
              terms={terms}
              pageRefs={exportPageRefs}
            />
          </DocumentPreviewViewport>
        </div>
      </div>

      {/* Modal ดึงงานจาก Project */}
      {showProjectModal && (
        <div className="fixed inset-0 !mt-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2">
                <FolderKanban className="w-5 h-5 text-purple-600" />
                ดึงรายการงานจาก Project
              </h3>
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm"
              >
                ปิด
              </button>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">เลือกโปรเจกต์</Label>
              <select
                value={importProjectId}
                onChange={(e) => {
                  setImportProjectId(e.target.value);
                  setSelectedTaskIds([]);
                }}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.tasks.length} งาน)
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-60 overflow-y-auto border rounded-xl divide-y">
              {(projects.find((p) => p.id === importProjectId)?.tasks || []).map(
                (t) => (
                  <label
                    key={t.id}
                    className="flex items-start gap-2.5 p-2.5 hover:bg-slate-50 cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selectedTaskIds.includes(t.id)}
                      onChange={(e) => {
                        setSelectedTaskIds((prev) =>
                          e.target.checked
                            ? [...prev, t.id]
                            : prev.filter((id) => id !== t.id)
                        );
                      }}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-semibold text-slate-800">{t.title}</p>
                      {t.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          {t.description}
                        </p>
                      )}
                    </div>
                  </label>
                )
              )}
              {(projects.find((p) => p.id === importProjectId)?.tasks || [])
                .length === 0 && (
                <p className="p-4 text-center text-xs text-slate-400">
                  ไม่มีรายการงานในโปรเจกต์นี้
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowProjectModal(false)}
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleImportTasksFromProject}
              >
                เพิ่มรายการที่เลือก ({selectedTaskIds.length})
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Modal อนุมัติเอกสารพร้อมตัวอย่าง */}
      <ApproveDocumentModal
        open={!!approveModal}
        doc={
          docId
            ? {
                id: docId,
                user_id: initialDoc?.user_id || "",
                doc_type: docType,
                doc_number: docNumber || "DRAFT",
                project_name: projectName,
                status,
                issue_date: issueDate,
                due_date: dueDate || null,
                template_id: templateId,
                theme_color: themeColor,
                issuer_snapshot: issuer,
                customer_snapshot: customer,
                signature_snapshot: signature,
                subtotal: totals.subtotal,
                discount_type: discountType,
                discount_value: discountValue,
                discount_amount: totals.discount_amount,
                vat_mode: vatMode,
                vat_rate: vatRate,
                vat_amount: totals.vat_amount,
                wht_rate: whtRate,
                wht_amount: totals.wht_amount,
                grand_total: totals.grand_total,
                net_payable: totals.net_payable,
                notes,
                terms,
                is_shared: initialDoc?.is_shared || false,
                created_at: initialDoc?.created_at || "",
                updated_at: initialDoc?.updated_at || "",
                items: totals.items,
              }
            : null
        }
        actionLabel={approveModal?.label || "อนุมัติ"}
        targetStatus={approveModal?.targetStatus || ""}
        isConfirming={isSavingDoc}
        onClose={() => setApproveModal(null)}
        onConfirm={handleConfirmApprove}
      />
    </div>
  );
}
