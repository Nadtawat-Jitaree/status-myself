import { Suspense } from "react";
import Notes from "../notes";
import { getNotesPageData } from "@/features/notes/actions/notes";
import { requirePremiumAccess } from "@/features/billing/lib/subscription";

export const metadata = {
  title: "Notes",
  description: "ระบบบันทึกข้อมูลใช้งานส่วนตัว",
  keywords: "Note บันทึกข้อมูล",
  openGraph: {
    title: "Notes | NJ Notes",
    description: "ระบบบันทึกข้อมูลใช้งานส่วนตัว",
    url: "https://puanj.com/notes/normal",
    siteName: "Notes | NJ Notes",
    images: [
      {
        url: "",
        width: 1200,
        height: 630,
        alt: "รูปปก",
      },
    ],
    locale: "th_TH",
    type: "website",
  },
  alternates: {
    canonical: "https://puanj.com/notes/normal",
  },
};

function NotesSkeleton() {
  return (
    <div className="flex justify-center items-center h-64 p-8">
      <div className="animate-spin h-8 w-8 rounded-full border-4 border-slate-800 border-t-transparent" />
    </div>
  );
}

async function NormalNotesContent() {
  await requirePremiumAccess();
  const initialData = await getNotesPageData("normal").catch(() => null);
  return <Notes noteType="normal" initialData={initialData} />;
}

export default function NormalNotesPage() {
  return (
    <Suspense fallback={<NotesSkeleton />}>
      <NormalNotesContent />
    </Suspense>
  );
}
