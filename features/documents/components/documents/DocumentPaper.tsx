"use client";

import React from "react";
import { formatCurrencyTHB } from "@/features/documents/lib/documents/calculator";
import { paginateDocumentItems } from "@/features/documents/lib/documents/pagination";
import {
  DOC_TYPE_META,
  type CustomerSnapshot,
  type DocumentTotalsResult,
  type DocumentType,
  type IssuerSnapshot,
  type SignatureSnapshot,
  type TemplateId,
  type VatMode,
} from "@/features/documents/lib/documents/types";

export interface DocumentPaperProps {
  docType: DocumentType;
  docNumber: string;
  projectName?: string | null;
  issueDate: string;
  dueDate?: string | null;
  templateId: TemplateId;
  themeColor: string;
  issuer: IssuerSnapshot;
  customer: CustomerSnapshot;
  signature: SignatureSnapshot;
  totals: DocumentTotalsResult;
  vatMode: VatMode;
  vatRate: number;
  whtRate: number;
  notes?: string | null;
  terms?: string | null;
  pageRefs?: React.MutableRefObject<(HTMLDivElement | null)[]>;
}

function formatDateTh(dateStr?: string | null): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("th-TH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function DocumentPaper({
  docType,
  docNumber,
  projectName,
  issueDate,
  dueDate,
  templateId,
  themeColor,
  issuer,
  customer,
  signature,
  totals,
  vatMode,
  vatRate,
  whtRate,
  notes,
  terms,
  pageRefs,
}: DocumentPaperProps) {
  const meta = DOC_TYPE_META[docType];
  const pages = paginateDocumentItems(totals.items);
  const totalPages = pages.length;
  const accent = themeColor || "#0f172a";

  return (
    <div className="flex flex-col items-center gap-6">
      {pages.map((page, idx) => {
        const isModern = templateId === "modern";
        const isMinimal = templateId === "minimal";

        return (
          <div
            key={page.pageIndex}
            ref={(el) => {
              if (pageRefs) pageRefs.current[idx] = el;
            }}
            data-doc-page="true"
            style={{ width: "794px", minHeight: "1123px", height: "1123px" }}
            className="bg-white text-slate-900 border border-slate-200 relative flex flex-col justify-between overflow-hidden shrink-0 select-none"
          >
            {/* Top Accent Bar สำหรับ Modern Template */}
            {isModern && (
              <div style={{ backgroundColor: accent }} className="h-3 w-full shrink-0" />
            )}

            <div className="flex-1 flex flex-col p-10">
              {/* ── HEADER ── */}
              {page.isFirstPage ? (
                <div className="mb-5">
                  <div className="flex justify-between items-start gap-6">
                    {/* ข้อมูลร้าน / ผู้ออกเอกสาร */}
                    <div className="flex items-start gap-4 flex-1">
                      {issuer.logo_url && (
                        <img
                          src={issuer.logo_url}
                          alt="Logo"
                          crossOrigin="anonymous"
                          className="w-16 h-16 object-contain rounded-lg border border-slate-100 bg-white shrink-0"
                        />
                      )}
                      <div className="space-y-0.5 text-[11px] leading-relaxed text-slate-600">
                        <h1 className="text-base font-bold text-slate-900 leading-tight">
                          {issuer.business_name || "ชื่อร้านค้า / บริษัท"}
                        </h1>
                        {issuer.entity_type === "company" && issuer.branch_name && (
                          <p className="text-[11px] font-medium text-slate-700">
                            ({issuer.branch_name})
                          </p>
                        )}
                        {issuer.address && (
                          <p className="max-w-sm whitespace-pre-line">{issuer.address}</p>
                        )}
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5">
                          {issuer.tax_id && (
                            <span>เลขประจำตัวผู้เสียภาษี: {issuer.tax_id}</span>
                          )}
                          {issuer.phone && <span>โทร: {issuer.phone}</span>}
                          {issuer.email && <span>อีเมล: {issuer.email}</span>}
                        </div>
                      </div>
                    </div>

                    {/* กล่องชื่อเอกสาร & เลขที่ */}
                    <div
                      className={`text-right shrink-0 ${
                        isModern
                          ? "rounded-xl px-4 py-3 text-white"
                          : isMinimal
                            ? "pb-2 border-b-2"
                            : "border-2 rounded-lg px-4 py-2.5"
                      }`}
                      style={
                        isModern
                          ? { backgroundColor: accent }
                          : { borderColor: accent }
                      }
                    >
                      <p
                        className={`text-lg font-extrabold tracking-tight ${
                          isModern ? "text-white" : ""
                        }`}
                        style={!isModern ? { color: accent } : undefined}
                      >
                        {meta.labelTh}
                      </p>
                      <p
                        className={`text-[10px] font-bold tracking-widest uppercase ${
                          isModern ? "text-white/80" : "text-slate-400"
                        }`}
                      >
                        {meta.labelEn}
                      </p>
                      <p
                        className={`text-xs font-bold mt-1 ${
                          isModern ? "text-white" : "text-slate-800"
                        }`}
                      >
                        เลขที่: {docNumber || "DRAFT"}
                      </p>
                    </div>
                  </div>

                  {/* กล่องข้อมูลลูกค้า & วันที่ */}
                  <div
                    className={`mt-5 grid grid-cols-12 gap-4 text-[11px] ${
                      isMinimal
                        ? "border-t border-b border-slate-200 py-3"
                        : "rounded-lg border border-slate-200 bg-slate-50/60 p-3.5"
                    }`}
                  >
                    <div className="col-span-7 space-y-0.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        ลูกค้า / Customer
                      </p>
                      <p className="text-xs font-bold text-slate-900">
                        {customer.name || "ไม่ได้ระบุชื่อลูกค้า"}
                        {customer.entity_type === "company" && customer.branch_name
                          ? ` (${customer.branch_name})`
                          : ""}
                      </p>
                      {customer.address && (
                        <p className="text-slate-600 whitespace-pre-line">{customer.address}</p>
                      )}
                      <div className="flex flex-wrap gap-x-3 text-slate-600">
                        {customer.tax_id && <span>Tax ID: {customer.tax_id}</span>}
                        {customer.phone && <span>โทร: {customer.phone}</span>}
                        {customer.contact_person && (
                          <span>ผู้ติดต่อ: {customer.contact_person}</span>
                        )}
                      </div>
                    </div>

                    <div className="col-span-5 space-y-1 text-right">
                      <div className="flex justify-end gap-3">
                        <span className="text-slate-500">{meta.dateLabel}:</span>
                        <span className="font-semibold text-slate-900 w-24">
                          {formatDateTh(issueDate)}
                        </span>
                      </div>
                      {dueDate && (
                        <div className="flex justify-end gap-3">
                          <span className="text-slate-500">{meta.dueDateLabel}:</span>
                          <span className="font-semibold text-slate-900 w-24">
                            {formatDateTh(dueDate)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-end gap-3">
                        <span className="text-slate-500">หน้า:</span>
                        <span className="font-semibold text-slate-900 w-24">
                          {page.pageIndex + 1} / {totalPages}
                        </span>
                      </div>
                    </div>

                    {projectName && (
                      <div className="col-span-12 pt-2 border-t border-slate-200/80 flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          ชื่องาน / Project:
                        </span>
                        <span className="font-bold text-slate-900">{projectName}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Compact Header สำหรับหน้า 2+ */
                <div className="mb-4 pb-2.5 border-b border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900">
                      {issuer.business_name}
                    </span>
                    <span className="text-slate-400 mx-2">|</span>
                    <span className="font-semibold" style={{ color: accent }}>
                      {meta.labelTh} ({docNumber})
                    </span>
                  </div>
                  <span className="text-slate-500 font-medium">
                    หน้า {page.pageIndex + 1} / {totalPages}
                  </span>
                </div>
              )}

              {/* ── ITEMS TABLE ── */}
              {page.items.length > 0 && (
                <div className="flex-1">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr
                        style={
                          isMinimal
                            ? { borderBottom: `2px solid ${accent}`, color: accent }
                            : { backgroundColor: accent, color: "#ffffff" }
                        }
                      >
                        <th className="py-2 px-2.5 text-center w-10 font-semibold">#</th>
                        <th className="py-2 px-2.5 text-left font-semibold">
                          รายการ (Description)
                        </th>
                        <th className="py-2 px-2 text-right w-16 font-semibold">จำนวน</th>
                        <th className="py-2 px-2 text-center w-16 font-semibold">หน่วย</th>
                        <th className="py-2 px-2.5 text-right w-24 font-semibold">
                          ราคา/หน่วย
                        </th>
                        <th className="py-2 px-2 text-right w-20 font-semibold">ส่วนลด</th>
                        <th className="py-2 px-2.5 text-right w-28 font-semibold">
                          จำนวนเงิน
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {page.items.map(({ item, globalIndex }) => (
                        <tr
                          key={globalIndex}
                          className="border-b border-slate-200/80 align-top"
                        >
                          <td className="py-2 px-2.5 text-center text-slate-500">
                            {globalIndex + 1}
                          </td>
                          <td className="py-2 px-2.5">
                            <p className="font-semibold text-slate-900">{item.name}</p>
                            {item.description && (
                              <p className="text-[10px] text-slate-500 whitespace-pre-line mt-0.5">
                                {item.description}
                              </p>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums">
                            {item.quantity}
                          </td>
                          <td className="py-2 px-2 text-center text-slate-600">
                            {item.unit || "งาน"}
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums">
                            {formatCurrencyTHB(item.unit_price)}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-slate-500">
                            {item.line_discount > 0
                              ? formatCurrencyTHB(item.line_discount)
                              : "-"}
                          </td>
                          <td className="py-2 px-2.5 text-right font-semibold tabular-nums text-slate-900">
                            {formatCurrencyTHB(item.line_total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* ── FOOTER (สรุปยอด, บัญชี, หมายเหตุ, ลายเซ็น) ── */}
              {page.showFooter && (
                <div className="mt-4 pt-3 border-t border-slate-200 space-y-5">
                  <div className="grid grid-cols-12 gap-6 items-start">
                    {/* ซ้าย: BahtText + ข้อมูลธนาคาร + หมายเหตุ */}
                    <div className="col-span-7 space-y-2.5 text-[11px]">
                      <div className="rounded-md bg-slate-100 px-3 py-2 font-semibold text-slate-800">
                        ตัวอักษร. ({totals.baht_text})
                      </div>

                      {docType === "billing_note" &&
                        (issuer.bank_info?.bank_name ||
                          issuer.bank_info?.account_number ||
                          issuer.bank_info?.promptpay) && (
                        <div className="rounded-md border border-slate-200 p-2.5 space-y-0.5 text-[10px] text-slate-600">
                          <p className="font-bold text-slate-800">ช่องทางชำระเงิน</p>
                          {issuer.bank_info.bank_name && (
                            <p>
                              ธนาคาร: {issuer.bank_info.bank_name}{" "}
                              {issuer.bank_info.account_number &&
                                `เลขที่ ${issuer.bank_info.account_number}`}
                            </p>
                          )}
                          {issuer.bank_info.account_name && (
                            <p>ชื่อบัญชี: {issuer.bank_info.account_name}</p>
                          )}
                          {issuer.bank_info.promptpay && (
                            <p>พร้อมเพย์: {issuer.bank_info.promptpay}</p>
                          )}
                        </div>
                      )}

                      {notes && (
                        <div className="text-[10px] text-slate-600">
                          <span className="font-bold text-slate-800">หมายเหตุ: </span>
                          <span className="whitespace-pre-line">{notes}</span>
                        </div>
                      )}
                      {terms && (
                        <div className="text-[10px] text-slate-500">
                          <span className="font-bold text-slate-700">เงื่อนไข: </span>
                          <span className="whitespace-pre-line">{terms}</span>
                        </div>
                      )}
                    </div>

                    {/* ขวา: สรุปยอดเงินและภาษี */}
                    <div className="col-span-5 space-y-1.5 text-[11px]">
                      <div className="flex justify-between text-slate-600">
                        <span>รวมเป็นเงิน (Subtotal)</span>
                        <span className="font-medium tabular-nums text-slate-900">
                          {formatCurrencyTHB(totals.subtotal)}
                        </span>
                      </div>

                      {totals.discount_amount > 0 && (
                        <div className="flex justify-between text-rose-600">
                          <span>ส่วนลดท้ายบิล</span>
                          <span className="tabular-nums">
                            -{formatCurrencyTHB(totals.discount_amount)}
                          </span>
                        </div>
                      )}

                      {vatMode !== "none" && (
                        <>
                          <div className="flex justify-between text-slate-600">
                            <span>มูลค่าก่อนภาษี</span>
                            <span className="tabular-nums">
                              {formatCurrencyTHB(totals.vat_base)}
                            </span>
                          </div>
                          <div className="flex justify-between text-slate-600">
                            <span>
                              ภาษีมูลค่าเพิ่ม ({vatRate}%{" "}
                              {vatMode === "include" ? "รวมในยอด" : ""})
                            </span>
                            <span className="tabular-nums">
                              {formatCurrencyTHB(totals.vat_amount)}
                            </span>
                          </div>
                        </>
                      )}

                      <div
                        className="flex justify-between pt-1.5 border-t font-bold text-xs"
                        style={{ borderColor: accent, color: accent }}
                      >
                        <span>จำนวนเงินรวมทั้งสิ้น</span>
                        <span className="tabular-nums">
                          {formatCurrencyTHB(totals.grand_total)} บาท
                        </span>
                      </div>

                      {whtRate > 0 && (
                        <>
                          <div className="flex justify-between text-slate-600">
                            <span>หักภาษี ณ ที่จ่าย ({whtRate}%)</span>
                            <span className="tabular-nums text-rose-600">
                              -{formatCurrencyTHB(totals.wht_amount)}
                            </span>
                          </div>
                          <div className="flex justify-between pt-1 border-t border-slate-200 font-bold text-xs text-slate-900">
                            <span>ยอดสุทธิที่ต้องชำระ</span>
                            <span className="tabular-nums">
                              {formatCurrencyTHB(totals.net_payable)} บาท
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* ช่องลายเซ็น 2 ฝั่ง */}
                  <div className="grid grid-cols-2 gap-10 pt-4 text-[11px]">
                    {/* ผู้รับ / ลูกค้า */}
                    <div className="flex flex-col items-center text-center">
                      <div className="h-14 w-48 border-b border-slate-300 flex items-end justify-center pb-1">
                        <span className="text-[10px] text-slate-300">ลงชื่อ</span>
                      </div>
                      <p className="font-semibold text-slate-800 mt-1.5">
                        ({signature.receiver_name || "........................................"})
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {signature.receiver_position ||
                          (docType === "quotation"
                            ? "ผู้อนุมัติสั่งซื้อ / ลูกค้า"
                            : "ผู้รับวางบิล / ผู้รับสินค้า")}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        วันที่: {signature.receiver_signed_date || "____/____/____"}
                      </p>
                    </div>

                    {/* ผู้ออกเอกสาร */}
                    <div className="flex flex-col items-center text-center">
                      <div className="h-14 w-48 border-b border-slate-300 flex items-end justify-center pb-1">
                        {signature.issuer_signature_url ? (
                          <img
                            src={signature.issuer_signature_url}
                            alt="Signature"
                            crossOrigin="anonymous"
                            className="max-h-13 object-contain"
                          />
                        ) : (
                          <span className="text-[10px] text-slate-300">ลงชื่อ</span>
                        )}
                      </div>
                      <p className="font-semibold text-slate-800 mt-1.5">
                        ({signature.issuer_name || "........................................"})
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {signature.issuer_position || "ผู้มีอำนาจลงนาม"}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        วันที่: {signature.issuer_signed_date || formatDateTh(issueDate)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
