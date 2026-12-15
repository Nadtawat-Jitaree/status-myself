import type {
  CalculatedLineItem,
  DiscountType,
  DocumentItemInput,
  DocumentTotalsResult,
  VatMode,
} from "./types";

/**
 * ปัดเศษทศนิยม 2 ตำแหน่งแบบ Half-Up เพื่อป้องกัน Floating-point drift
 */
export function roundHalfUp(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatCurrencyTHB(amount: number): string {
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundHalfUp(amount, 2));
}

export interface CalculateTotalsParams {
  items: DocumentItemInput[];
  discountType: DiscountType;
  discountValue: number;
  vatMode: VatMode;
  vatRate: number;
  whtRate: number;
}

/**
 * Pure Financial Calculation Engine (ใช้ชุดเดียวกันทั้ง Client Preview และ Server Validation)
 */
export function calculateDocumentTotals(
  params: CalculateTotalsParams
): DocumentTotalsResult {
  const { items, discountType, discountValue, vatMode, vatRate, whtRate } = params;

  const calculatedItems: CalculatedLineItem[] = items.map((item, idx) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unit_price) || 0);
    const dVal = Math.max(0, Number(item.discount_value) || 0);

    const lineGross = roundHalfUp(qty * price);
    const rawDiscount =
      item.discount_type === "percent"
        ? roundHalfUp(lineGross * (Math.min(100, dVal) / 100))
        : roundHalfUp(dVal);
    const lineDiscount = Math.min(lineGross, rawDiscount);
    const lineTotal = roundHalfUp(lineGross - lineDiscount);

    return {
      ...item,
      sort_order: item.sort_order ?? idx,
      quantity: qty,
      unit_price: price,
      discount_value: dVal,
      line_gross: lineGross,
      line_discount: lineDiscount,
      line_total: lineTotal,
    };
  });

  const subtotal = roundHalfUp(
    calculatedItems.reduce((sum, it) => sum + it.line_total, 0)
  );

  const rawBillDiscount =
    discountType === "percent"
      ? roundHalfUp(subtotal * (Math.min(100, Math.max(0, discountValue)) / 100))
      : roundHalfUp(Math.max(0, discountValue));
  const discountAmount = Math.min(subtotal, rawBillDiscount);
  const afterDiscount = roundHalfUp(subtotal - discountAmount);

  // ส่วนที่ไม่ยกเว้น VAT (คำนวณสัดส่วนหลังหักส่วนลดท้ายบิล)
  const vatableRatio =
    subtotal > 0
      ? calculatedItems
          .filter((i) => !i.is_vat_exempt)
          .reduce((s, i) => s + i.line_total, 0) / subtotal
      : 1;
  const vatableAfterDiscount = roundHalfUp(afterDiscount * vatableRatio);

  const safeVatRate = Math.max(0, Number(vatRate) || 0);
  const safeWhtRate = Math.max(0, Number(whtRate) || 0);

  let vatBase = afterDiscount;
  let vatAmount = 0;
  let grandTotal = afterDiscount;

  if (vatMode === "exclude" && safeVatRate > 0) {
    vatBase = afterDiscount;
    vatAmount = roundHalfUp(vatableAfterDiscount * (safeVatRate / 100));
    grandTotal = roundHalfUp(afterDiscount + vatAmount);
  } else if (vatMode === "include" && safeVatRate > 0) {
    vatAmount = roundHalfUp(
      (vatableAfterDiscount * safeVatRate) / (100 + safeVatRate)
    );
    vatBase = roundHalfUp(afterDiscount - vatAmount);
    grandTotal = afterDiscount;
  }

  // ภาษีหัก ณ ที่จ่าย คำนวณจากยอดก่อน VAT (vatBase)
  const whtAmount =
    safeWhtRate > 0 ? roundHalfUp(vatBase * (safeWhtRate / 100)) : 0;
  const netPayable = roundHalfUp(Math.max(0, grandTotal - whtAmount));

  return {
    items: calculatedItems,
    subtotal,
    discount_amount: discountAmount,
    after_discount: afterDiscount,
    vat_base: vatBase,
    vat_amount: vatAmount,
    wht_amount: whtAmount,
    grand_total: grandTotal,
    net_payable: netPayable,
    baht_text: numberToThaiBahtText(grandTotal),
  };
}

const THAI_DIGITS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const THAI_POSITIONS = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"];

function readThaiInteger(numStr: string): string {
  if (!numStr || /^0+$/.test(numStr)) return "";
  let result = "";
  const len = numStr.length;

  for (let i = 0; i < len; i++) {
    const digit = Number(numStr[i]);
    const pos = len - i - 1;
    const posMod = pos % 6;

    if (digit !== 0) {
      if (posMod === 1 && digit === 1) {
        result += "สิบ";
      } else if (posMod === 1 && digit === 2) {
        result += "ยี่สิบ";
      } else if (posMod === 0 && digit === 1 && len > 1 && numStr[i - 1] !== "0") {
        result += "เอ็ด";
      } else {
        result += THAI_DIGITS[digit] + THAI_POSITIONS[posMod];
      }
    }

    if (pos > 0 && posMod === 0) {
      result += "ล้าน";
    }
  }

  return result;
}

/**
 * แปลงจำนวนเงินเป็นคำอ่านภาษาไทยมาตรฐาน (เช่น 1070.50 -> หนึ่งพันเจ็ดสิบบาทห้าสิบสตางค์)
 */
export function numberToThaiBahtText(amount: number): string {
  const rounded = roundHalfUp(Math.abs(amount), 2);
  if (rounded === 0) return "ศูนย์บาทถ้วน";

  const [intPart, decPart = "00"] = rounded.toFixed(2).split(".");
  const bahtWords = readThaiInteger(intPart);
  const satangWords = readThaiInteger(decPart);

  let text = amount < 0 ? "ลบ" : "";
  if (bahtWords) {
    text += bahtWords + "บาท";
  }
  if (satangWords) {
    text += satangWords + "สตางค์";
  } else {
    text += "ถ้วน";
  }

  return text;
}
