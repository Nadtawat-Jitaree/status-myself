import { Loader2 } from "lucide-react";

export default function DocumentsLoading() {
  return (
    <div className="max-w-6xl mx-auto py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
      <Loader2 className="w-7 h-7 animate-spin text-slate-700" />
      <p className="text-xs font-medium">กำลังโหลดข้อมูลเอกสาร...</p>
    </div>
  );
}
