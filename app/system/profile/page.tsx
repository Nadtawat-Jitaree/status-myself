import { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUserProfile } from "@/features/profile/actions/profile";
import { ProfileFormClient } from "./ProfileFormClient";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "แก้ไขโปรไฟล์ผู้ใช้งาน | NJ Notes",
  description: "จัดการชื่อ รูปภาพโปรไฟล์ และช่องทางการติดต่อโซเชียลมีเดีย",
};

async function ProfileContent() {
  const profile = await getCurrentUserProfile();

  if (!profile) {
    redirect("/auth/login?next=/system/profile");
  }

  return <ProfileFormClient initialProfile={profile} />;
}

function ProfileSkeleton() {
  return (
    <div className="container mx-auto px-4 sm:px-8 py-6 sm:py-9 max-w-6xl flex flex-col gap-6 border-2 rounded-3xl animate-pulse bg-card/40">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-5 border-b">
        <div className="space-y-2">
          <div className="h-8 bg-muted rounded-lg w-64" />
          <div className="h-4 bg-muted rounded-lg w-80" />
        </div>
        <div className="h-9 bg-muted rounded-md w-full sm:w-32" />
      </div>
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
        <div className="hidden lg:flex flex-col gap-2 w-72 shrink-0">
          <div className="h-16 bg-muted rounded-2xl" />
          <div className="h-16 bg-muted rounded-2xl" />
          <div className="h-16 bg-muted rounded-2xl" />
        </div>
        <div className="flex-1 w-full space-y-6">
          <div className="h-48 bg-muted rounded-xl" />
          <div className="h-32 bg-muted rounded-xl" />
          <div className="h-64 bg-muted rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}
