import type { CalculatedLineItem } from "./types";

export interface DocumentPageSlice {
  pageIndex: number;
  isFirstPage: boolean;
  isLastPage: boolean;
  showFooter: boolean;
  items: Array<{ item: CalculatedLineItem; globalIndex: number }>;
}

/**
 * คำนวณน้ำหนักความสูงโดยประมาณของแต่ละแถวรายการ (หน่วย: pt/px เทียบเท่า)
 * ความสูงพื้นที่เนื้อหา A4 (1123px - padding 80px = ~1043px)
 */
function estimateItemHeight(item: CalculatedLineItem): number {
  const baseRow = 34;
  const descLines = item.description
    ? Math.ceil(item.description.length / 45) + (item.description.split("\n").length - 1)
    : 0;
  return baseRow + descLines * 14;
}

/**
 * แบ่งรายการสินค้า/บริการลงหน้ากระดาษ A4 อัตโนมัติ
 * - หน้าแรกมี Header เต็ม (~260px)
 * - หน้าถัดไปมี Header แบบย่อ (~95px)
 * - หน้าสุดท้ายต้องเหลือพื้นที่ให้ Footer สรุปยอด + ลายเซ็น (~290px)
 */
export function paginateDocumentItems(
  items: CalculatedLineItem[]
): DocumentPageSlice[] {
  const PAGE_CONTENT_HEIGHT = 980;
  const FIRST_HEADER_HEIGHT = 265;
  const COMPACT_HEADER_HEIGHT = 95;
  const TABLE_HEADER_HEIGHT = 36;
  const FOOTER_HEIGHT = 285;

  if (items.length === 0) {
    return [
      {
        pageIndex: 0,
        isFirstPage: true,
        isLastPage: true,
        showFooter: true,
        items: [],
      },
    ];
  }

  const pages: DocumentPageSlice[] = [];
  let currentItems: Array<{ item: CalculatedLineItem; globalIndex: number }> = [];
  let isFirst = true;
  let usedHeight = FIRST_HEADER_HEIGHT + TABLE_HEADER_HEIGHT;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rowH = estimateItemHeight(item);

    if (usedHeight + rowH > PAGE_CONTENT_HEIGHT && currentItems.length > 0) {
      pages.push({
        pageIndex: pages.length,
        isFirstPage: isFirst,
        isLastPage: false,
        showFooter: false,
        items: currentItems,
      });
      isFirst = false;
      currentItems = [];
      usedHeight = COMPACT_HEADER_HEIGHT + TABLE_HEADER_HEIGHT;
    }

    currentItems.push({ item, globalIndex: i });
    usedHeight += rowH;
  }

  // ตรวจสอบว่าหน้าสุดท้ายเหลือที่พอสำหรับ Footer หรือไม่
  if (usedHeight + FOOTER_HEIGHT <= PAGE_CONTENT_HEIGHT) {
    pages.push({
      pageIndex: pages.length,
      isFirstPage: isFirst,
      isLastPage: true,
      showFooter: true,
      items: currentItems,
    });
  } else {
    pages.push({
      pageIndex: pages.length,
      isFirstPage: isFirst,
      isLastPage: false,
      showFooter: false,
      items: currentItems,
    });
    pages.push({
      pageIndex: pages.length,
      isFirstPage: false,
      isLastPage: true,
      showFooter: true,
      items: [],
    });
  }

  return pages;
}
