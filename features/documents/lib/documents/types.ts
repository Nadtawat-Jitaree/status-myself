export type EntityType = "individual" | "company";
export type DocumentType = "quotation" | "billing_note" | "receipt";
export type DiscountType = "amount" | "percent";
export type VatMode = "none" | "exclude" | "include";
export type TemplateId = "standard" | "modern" | "minimal";

export interface BankInfo {
  bank_name?: string;
  account_name?: string;
  account_number?: string;
  promptpay?: string;
}

export interface IssuerSnapshot {
  entity_type: EntityType;
  business_name: string;
  branch_name?: string | null;
  tax_id?: string | null;
  is_vat_registered?: boolean;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logo_url?: string | null;
  bank_info?: BankInfo | null;
}

export interface CustomerSnapshot {
  entity_type: EntityType;
  name: string;
  branch_name?: string | null;
  tax_id?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  contact_person?: string | null;
}

export interface SignatureSnapshot {
  issuer_signature_url?: string | null;
  issuer_name?: string | null;
  issuer_position?: string | null;
  issuer_signed_date?: string | null;
  receiver_name?: string | null;
  receiver_position?: string | null;
  receiver_signed_date?: string | null;
}

export interface DocumentItemInput {
  id?: string;
  task_id?: string | null;
  sort_order: number;
  name: string;
  description?: string | null;
  quantity: number;
  unit?: string | null;
  unit_price: number;
  discount_type: DiscountType;
  discount_value: number;
  is_vat_exempt?: boolean;
}

export interface CalculatedLineItem extends DocumentItemInput {
  line_gross: number;
  line_discount: number;
  line_total: number;
}

export interface DocumentTotalsResult {
  items: CalculatedLineItem[];
  subtotal: number;
  discount_amount: number;
  after_discount: number;
  vat_base: number;
  vat_amount: number;
  wht_amount: number;
  grand_total: number;
  net_payable: number;
  baht_text: string;
}

export interface CustomerRecord {
  id: string;
  user_id: string;
  entity_type: EntityType;
  name: string;
  branch_name?: string | null;
  tax_id?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  contact_person?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DocumentRecord {
  id: string;
  user_id: string;
  customer_id?: string | null;
  project_id?: string | null;
  project_name?: string | null;
  parent_document_id?: string | null;
  doc_type: DocumentType;
  doc_number: string;
  status: string;
  issue_date: string;
  due_date?: string | null;
  template_id: TemplateId;
  theme_color: string;
  issuer_snapshot: IssuerSnapshot;
  customer_snapshot: CustomerSnapshot;
  signature_snapshot: SignatureSnapshot;
  subtotal: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  vat_mode: VatMode;
  vat_rate: number;
  vat_amount: number;
  wht_rate: number;
  wht_amount: number;
  grand_total: number;
  net_payable: number;
  notes?: string | null;
  terms?: string | null;
  is_shared: boolean;
  share_token?: string | null;
  created_at: string;
  updated_at: string;
  items?: CalculatedLineItem[];
  child_document?: {
    id: string;
    doc_type: DocumentType;
    doc_number: string;
  } | null;
}

export const DOC_TYPE_META: Record<
  DocumentType,
  {
    labelTh: string;
    labelEn: string;
    defaultPrefix: string;
    defaultColor: string;
    dateLabel: string;
    dueDateLabel: string;
    statuses: { value: string; label: string; color: string }[];
  }
> = {
  quotation: {
    labelTh: "ใบเสนอราคา",
    labelEn: "QUOTATION",
    defaultPrefix: "QT",
    defaultColor: "#0f172a",
    dateLabel: "วันที่ออกเอกสาร",
    dueDateLabel: "ยืนยันราคาถึงวันที่",
    statuses: [
      { value: "draft", label: "ร่าง", color: "bg-slate-100 text-slate-700" },
      { value: "sent", label: "ส่งแล้ว", color: "bg-blue-100 text-blue-700" },
      { value: "accepted", label: "อนุมัติแล้ว", color: "bg-emerald-100 text-emerald-700" },
      { value: "rejected", label: "ไม่อนุมัติ", color: "bg-rose-100 text-rose-700" },
      { value: "expired", label: "หมดอายุ", color: "bg-amber-100 text-amber-700" },
    ],
  },
  billing_note: {
    labelTh: "ใบวางบิล / ใบแจ้งหนี้",
    labelEn: "BILLING NOTE / INVOICE",
    defaultPrefix: "BL",
    defaultColor: "#be123c",
    dateLabel: "วันที่วางบิล",
    dueDateLabel: "วันครบกำหนดชำระ",
    statuses: [
      { value: "draft", label: "ร่าง", color: "bg-slate-100 text-slate-700" },
      { value: "issued", label: "ออกแล้ว / รอชำระ", color: "bg-blue-100 text-blue-700" },
      { value: "partial_paid", label: "ชำระบางส่วน", color: "bg-amber-100 text-amber-700" },
      { value: "paid", label: "ชำระแล้ว", color: "bg-emerald-100 text-emerald-700" },
      { value: "overdue", label: "เกินกำหนด", color: "bg-rose-100 text-rose-700" },
      { value: "void", label: "ยกเลิก", color: "bg-slate-200 text-slate-500" },
    ],
  },
  receipt: {
    labelTh: "ใบเสร็จรับเงิน",
    labelEn: "RECEIPT",
    defaultPrefix: "RC",
    defaultColor: "#047857",
    dateLabel: "วันที่รับเงิน",
    dueDateLabel: "วันที่อ้างอิง",
    statuses: [
      { value: "draft", label: "ร่าง", color: "bg-slate-100 text-slate-700" },
      { value: "issued", label: "ออกใบเสร็จแล้ว", color: "bg-emerald-100 text-emerald-700" },
      { value: "void", label: "ยกเลิก", color: "bg-slate-200 text-slate-500" },
    ],
  },
};
