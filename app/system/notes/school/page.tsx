import { Suspense } from "react";
import Notes from "../notes";
import { getNotesPageData } from "@/features/notes/actions/notes";
import { requirePremiumAccess } from "@/features/billing/lib/subscription";

export const metadata = {
  title: "School Notes",
  description: "ระบบบันทึกการเรียนมหาวิทยาลัย",
};

function NotesSkeleton() {
  return (
    <div className="flex justify-center items-center h-64 p-8">
      <div className="animate-spin h-8 w-8 rounded-full border-4 border-slate-800 border-t-transparent" />
    </div>
  );
}

async function SchoolNotesContent() {
  await requirePremiumAccess();
  const initialData = await getNotesPageData("school").catch(() => null);
  return <Notes noteType="school" initialData={initialData} />;
}

export default function SchoolNotesPage() {
  return (
    <Suspense fallback={<NotesSkeleton />}>
      <SchoolNotesContent />
    </Suspense>
  );
}
