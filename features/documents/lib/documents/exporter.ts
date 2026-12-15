"use client";

import * as htmlToImage from "html-to-image";
import { PDFDocument } from "pdf-lib";

export interface ExportProgress {
  current: number;
  total: number;
  message: string;
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Export PNG แบบ Queue ทีละหน้า (หน้า 1 -> หน้า 2 -> หน้า 3...)
 * ใส่หน่วงเวลา 400ms ระหว่างแต่ละไฟล์เพื่อป้องกันเบราว์เซอร์บล็อก Multiple Downloads
 */
export async function exportDocumentPngQueue(
  pageElements: HTMLElement[],
  docNumber: string,
  onProgress?: (progress: ExportProgress) => void
): Promise<void> {
  const total = pageElements.length;
  if (total === 0) return;

  const safeName = (docNumber || "document").replace(/[^a-zA-Z0-9_-]/g, "_");

  for (let i = 0; i < total; i++) {
    onProgress?.({
      current: i + 1,
      total,
      message: `กำลังสร้างและดาวน์โหลดรูปภาพหน้า ${i + 1}/${total}...`,
    });

    const dataUrl = await htmlToImage.toPng(pageElements[i], {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      cacheBust: true,
    });

    const fileName =
      total === 1 ? `${safeName}.png` : `${safeName}_page_${i + 1}.png`;
    triggerDownload(dataUrl, fileName);

    if (i < total - 1) {
      await delay(420);
    }
  }
}

/**
 * Export PDF รวมทุกหน้า A4 ด้วย pdf-lib
 */
export async function exportDocumentPdf(
  pageElements: HTMLElement[],
  docNumber: string,
  onProgress?: (progress: ExportProgress) => void
): Promise<void> {
  const total = pageElements.length;
  if (total === 0) return;

  const pdfDoc = await PDFDocument.create();
  // ขนาด A4 ในหน่วย points (595.28 x 841.89)
  const A4_WIDTH = 595.28;
  const A4_HEIGHT = 841.89;

  for (let i = 0; i < total; i++) {
    onProgress?.({
      current: i + 1,
      total,
      message: `กำลังประมวลผล PDF หน้า ${i + 1}/${total}...`,
    });

    const pngDataUrl = await htmlToImage.toPng(pageElements[i], {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      cacheBust: true,
    });

    const pngBytes = await fetch(pngDataUrl).then((res) => res.arrayBuffer());
    const pngImage = await pdfDoc.embedPng(pngBytes);
    const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);

    page.drawImage(pngImage, {
      x: 0,
      y: 0,
      width: A4_WIDTH,
      height: A4_HEIGHT,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
  const blobUrl = URL.createObjectURL(blob);
  const safeName = (docNumber || "document").replace(/[^a-zA-Z0-9_-]/g, "_");

  triggerDownload(blobUrl, `${safeName}.pdf`);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
}
