"use server";

import { createClient } from "@/lib/supabase/server";
import { getSubscriptionInfo } from "@/features/billing/lib/subscription";
import { parseQuotaError } from "@/features/quotas/lib/daily-quota";
import { calculateDocumentTotals } from "@/features/documents/lib/documents/calculator";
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
import { revalidatePath } from "next/cache";
import crypto from "crypto";

async function requirePremiumUser() {
  const sub = await getSubscriptionInfo();
  if (!sub || !sub.isPremium) {
    throw new Error("ฟีเจอร์นี้สงวนสิทธิ์เฉพาะสมาชิก Premium เท่านั้น");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("กรุณาเข้าสู่ระบบก่อนทำรายการ");
  return { supabase, user };
}

export async function getDocumentsAction(
  docType?: DocumentType
): Promise<DocumentRecord[]> {
  const { supabase, user } = await requirePremiumUser();
  let query = supabase
    .from("documents")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (docType) {
    query = query.eq("doc_type", docType);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data || []) as DocumentRecord[];

  // เชื่อมข้อมูลเอกสารลูก (parent_document_id -> child_document) เพื่อเช็กว่าสร้างขั้นถัดไปแล้วหรือยัง
  const childMap = new Map<
    string,
    { id: string; doc_type: DocumentType; doc_number: string }
  >();
  for (const r of rows) {
    if (r.parent_document_id && !childMap.has(r.parent_document_id)) {
      childMap.set(r.parent_document_id, {
        id: r.id,
        doc_type: r.doc_type,
        doc_number: r.doc_number,
      });
    }
  }

  return rows.map((r) => ({
    ...r,
    child_document: childMap.get(r.id) || null,
  }));
}

export async function getDocumentByIdAction(
  id: string
): Promise<DocumentRecord | null> {
  const { supabase, user } = await requirePremiumUser();
  const { data: doc, error } = await supabase
    .from("documents")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !doc) return null;

  const { data: items } = await supabase
    .from("document_items")
    .select("*")
    .eq("document_id", doc.id)
    .order("sort_order", { ascending: true });

  const { data: childDoc } = await supabase
    .from("documents")
    .select("id, doc_type, doc_number")
    .eq("parent_document_id", doc.id)
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  return {
    ...(doc as DocumentRecord),
    items: (items || []) as any[],
    child_document: childDoc
      ? {
          id: childDoc.id,
          doc_type: childDoc.doc_type as DocumentType,
          doc_number: childDoc.doc_number,
        }
      : null,
  };
}

export async function getSharedDocumentAction(
  token: string
): Promise<DocumentRecord | null> {
  const supabase = await createClient();
  const { data: doc, error } = await supabase
    .from("documents")
    .select("*")
    .eq("share_token", token)
    .eq("is_shared", true)
    .single();

  if (error || !doc) return null;

  const { data: items } = await supabase
    .from("document_items")
    .select("*")
    .eq("document_id", doc.id)
    .order("sort_order", { ascending: true });

  return {
    ...(doc as DocumentRecord),
    items: (items || []) as any[],
  };
}

export interface SaveDocumentPayload {
  id?: string;
  doc_type: DocumentType;
  doc_number?: string;
  status?: string;
  issue_date: string;
  due_date?: string | null;
  project_id?: string | null;
  project_name?: string | null;
  customer_id?: string | null;
  parent_document_id?: string | null;
  template_id: TemplateId;
  theme_color: string;
  issuer_snapshot: IssuerSnapshot;
  customer_snapshot: CustomerSnapshot;
  signature_snapshot: SignatureSnapshot;
  discount_type: DiscountType;
  discount_value: number;
  vat_mode: VatMode;
  vat_rate: number;
  wht_rate: number;
  notes?: string | null;
  terms?: string | null;
  items: DocumentItemInput[];
}

export async function saveDocumentAction(
  payload: SaveDocumentPayload
): Promise<DocumentRecord> {
  const { supabase, user } = await requirePremiumUser();

  if (!payload.project_name?.trim()) {
    throw new Error("กรุณากรอกชื่องาน / โปรเจกต์");
  }
  if (!payload.issue_date) {
    throw new Error("กรุณาระบุวันที่ออกเอกสาร");
  }
  if (!payload.customer_snapshot?.name?.trim()) {
    throw new Error("กรุณากรอกชื่อลูกค้า / ชื่อบริษัท");
  }
  if (!payload.items || payload.items.length === 0) {
    throw new Error("กรุณาเพิ่มรายการอย่างน้อย 1 รายการ");
  }

  const totals = calculateDocumentTotals({
    items: payload.items,
    discountType: payload.discount_type,
    discountValue: payload.discount_value,
    vatMode: payload.vat_mode,
    vatRate: payload.vat_rate,
    whtRate: payload.wht_rate,
  });

  let docNumber = payload.doc_number?.trim();
  if (!payload.id && !docNumber) {
    // ดึง prefix จาก profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("qt_prefix, bl_prefix, rc_prefix")
      .eq("id", user.id)
      .single();

    const prefix =
      payload.doc_type === "quotation"
        ? profile?.qt_prefix || "QT"
        : payload.doc_type === "billing_note"
          ? profile?.bl_prefix || "BL"
          : profile?.rc_prefix || "RC";

    const issueDate = payload.issue_date || new Date().toISOString().slice(0, 10);
    const periodKey = issueDate.slice(0, 7).replace("-", "");

    const { data: generatedNumber, error: seqError } = await supabase.rpc(
      "next_document_number",
      {
        p_user_id: user.id,
        p_doc_type: payload.doc_type,
        p_period_key: periodKey,
        p_prefix: prefix,
      }
    );

    if (seqError || !generatedNumber) {
      docNumber = `${prefix}-${periodKey}-${Date.now().toString().slice(-4)}`;
    } else {
      docNumber = generatedNumber as string;
    }
  }

  const recordData = {
    user_id: user.id,
    customer_id: payload.customer_id || null,
    project_id: payload.project_id || null,
    project_name: payload.project_name?.trim() || null,
    parent_document_id: payload.parent_document_id || null,
    doc_type: payload.doc_type,
    doc_number: docNumber!,
    status: payload.status || "draft",
    issue_date: payload.issue_date,
    due_date: payload.due_date || null,
    template_id: payload.template_id || "standard",
    theme_color: payload.theme_color || "#0f172a",
    issuer_snapshot: payload.issuer_snapshot,
    customer_snapshot: payload.customer_snapshot,
    signature_snapshot: payload.signature_snapshot,
    subtotal: totals.subtotal,
    discount_type: payload.discount_type,
    discount_value: payload.discount_value,
    discount_amount: totals.discount_amount,
    vat_mode: payload.vat_mode,
    vat_rate: payload.vat_rate,
    vat_amount: totals.vat_amount,
    wht_rate: payload.wht_rate,
    wht_amount: totals.wht_amount,
    grand_total: totals.grand_total,
    net_payable: totals.net_payable,
    notes: payload.notes || null,
    terms: payload.terms || null,
    updated_at: new Date().toISOString(),
  };

  let savedDoc: any;
  if (payload.id) {
    const { data, error } = await supabase
      .from("documents")
      .update(recordData)
      .eq("id", payload.id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error) throw new Error(parseQuotaError(error) || error.message);
    savedDoc = data;
    await supabase.from("document_items").delete().eq("document_id", savedDoc.id);
  } else {
    const { data, error } = await supabase
      .from("documents")
      .insert(recordData)
      .select()
      .single();

    if (error) throw new Error(parseQuotaError(error) || error.message);
    savedDoc = data;
  }

  if (totals.items.length > 0) {
    const itemRows = totals.items.map((item, idx) => ({
      document_id: savedDoc.id,
      task_id: item.task_id || null,
      sort_order: idx,
      name: item.name,
      description: item.description || null,
      quantity: item.quantity,
      unit: item.unit || "งาน",
      unit_price: item.unit_price,
      discount_type: item.discount_type,
      discount_value: item.discount_value,
      line_total: item.line_total,
      is_vat_exempt: Boolean(item.is_vat_exempt),
    }));

    const { error: itemsError } = await supabase
      .from("document_items")
      .insert(itemRows);
    if (itemsError) throw new Error(itemsError.message);
  }

  revalidatePath("/system/documents");
  revalidatePath(`/system/documents/${savedDoc.id}`);
  return {
    ...(savedDoc as DocumentRecord),
    items: totals.items,
  };
}

export async function updateDocumentStatusAction(id: string, status: string) {
  const { supabase, user } = await requirePremiumUser();
  const { error } = await supabase
    .from("documents")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath("/system/documents");
  revalidatePath(`/system/documents/${id}`);
}

export async function convertDocumentAction(
  sourceId: string,
  targetType: DocumentType
): Promise<DocumentRecord> {
  const { supabase, user } = await requirePremiumUser();
  const source = await getDocumentByIdAction(sourceId);
  if (!source) throw new Error("ไม่พบเอกสารต้นทาง");

  // บังคับขั้นตอน: ใบเสนอราคา (ต้องอนุมัติแล้ว) -> ใบวางบิล (ต้องอนุมัติ/ออกแล้ว) -> ใบเสร็จรับเงิน
  if (source.doc_type === "quotation") {
    if (targetType !== "billing_note") {
      throw new Error("ใบเสนอราคาสามารถนำไปสร้างเป็นใบวางบิลได้เท่านั้น");
    }
    if (source.status !== "accepted") {
      throw new Error("กรุณาอนุมัติใบเสนอราคาก่อนสร้างใบวางบิล");
    }
  }
  if (source.doc_type === "billing_note") {
    if (targetType !== "receipt") {
      throw new Error("ใบวางบิลสามารถนำไปสร้างเป็นใบเสร็จรับเงินได้เท่านั้น");
    }
    if (source.status === "draft" || source.status === "void") {
      throw new Error("กรุณาอนุมัติใบวางบิลก่อนสร้างใบเสร็จรับเงิน");
    }
  }
  if (source.doc_type === "receipt") {
    throw new Error("ใบเสร็จรับเงินเป็นขั้นตอนสุดท้ายแล้ว");
  }

  // ตรวจสอบว่าเคยสร้างเอกสารขั้นถัดไปแล้วหรือยัง (หากลบอันเก่าแล้วจะสร้างใหม่ได้)
  const { data: existingChild } = await supabase
    .from("documents")
    .select("id, doc_number")
    .eq("parent_document_id", source.id)
    .eq("doc_type", targetType)
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (existingChild) {
    throw new Error(
      `เอกสารนี้ได้สร้าง${DOC_TYPE_META[targetType].labelTh}ไปแล้ว (${existingChild.doc_number}) หากต้องการสร้างใหม่ กรุณาลบเอกสารเดิมก่อน`
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  return saveDocumentAction({
    doc_type: targetType,
    status: "draft",
    issue_date: today,
    due_date: null,
    project_id: source.project_id || null,
    project_name: source.project_name || null,
    customer_id: source.customer_id || null,
    parent_document_id: source.id,
    template_id: source.template_id,
    theme_color: DOC_TYPE_META[targetType].defaultColor,
    issuer_snapshot: source.issuer_snapshot,
    customer_snapshot: source.customer_snapshot,
    signature_snapshot: source.signature_snapshot,
    discount_type: source.discount_type,
    discount_value: source.discount_value,
    vat_mode: source.vat_mode,
    vat_rate: source.vat_rate,
    wht_rate: source.wht_rate,
    notes: source.notes,
    terms: source.terms,
    items: (source.items || []).map((it, idx) => ({
      task_id: it.task_id || null,
      sort_order: idx,
      name: it.name,
      description: it.description,
      quantity: it.quantity,
      unit: it.unit,
      unit_price: it.unit_price,
      discount_type: it.discount_type,
      discount_value: it.discount_value,
      is_vat_exempt: it.is_vat_exempt,
    })),
  });
}

export async function toggleShareDocumentAction(id: string, isShared: boolean) {
  const { supabase, user } = await requirePremiumUser();
  const { data: existing } = await supabase
    .from("documents")
    .select("share_token")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  const token = existing?.share_token || crypto.randomBytes(12).toString("hex");
  const { error } = await supabase
    .from("documents")
    .update({
      is_shared: isShared,
      share_token: token,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath(`/system/documents/${id}`);
  return { share_token: token, is_shared: isShared };
}

export async function deleteDocumentAction(id: string) {
  const { supabase, user } = await requirePremiumUser();
  const { error } = await supabase
    .from("documents")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath("/system/documents");
}

export async function getCustomersAction(): Promise<CustomerRecord[]> {
  const { supabase, user } = await requirePremiumUser();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("user_id", user.id)
    .order("name", { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as CustomerRecord[];
}

export async function upsertCustomerAction(
  customer: Partial<CustomerRecord> & { name: string }
): Promise<CustomerRecord> {
  const { supabase, user } = await requirePremiumUser();
  const payload = {
    user_id: user.id,
    entity_type: customer.entity_type || "individual",
    name: customer.name.trim(),
    branch_name: customer.branch_name?.trim() || null,
    tax_id: customer.tax_id?.trim() || null,
    address: customer.address?.trim() || null,
    phone: customer.phone?.trim() || null,
    email: customer.email?.trim() || null,
    contact_person: customer.contact_person?.trim() || null,
    updated_at: new Date().toISOString(),
  };

  if (customer.id) {
    const { data, error } = await supabase
      .from("customers")
      .update(payload)
      .eq("id", customer.id)
      .eq("user_id", user.id)
      .select()
      .single();
    if (error) throw new Error(parseQuotaError(error) || error.message);
    return data as CustomerRecord;
  }

  const { data, error } = await supabase
    .from("customers")
    .insert(payload)
    .select()
    .single();
  if (error) throw new Error(parseQuotaError(error) || error.message);
  return data as CustomerRecord;
}

export async function getProjectsWithTasksForDocumentsAction() {
  const { supabase, user } = await requirePremiumUser();
  const { data: projects, error } = await supabase
    .from("projects")
    .select("id, name, status, tasks(id, title, description, status)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (projects || []) as Array<{
    id: string;
    name: string;
    status: string;
    tasks: Array<{
      id: string;
      title: string;
      description: string | null;
      status: string;
    }>;
  }>;
}
