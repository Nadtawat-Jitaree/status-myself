import { requirePremiumAccess } from "@/features/billing/lib/subscription";
import { getCurrentUserProfile } from "@/features/profile/actions/profile";
import {
  getCustomersAction,
  getProjectsWithTasksForDocumentsAction,
} from "@/features/documents/actions/documents";
import { DocumentEditorClient } from "@/features/documents/components/documents/DocumentEditorClient";
import type { DocumentType } from "@/features/documents/lib/documents/types";

export const dynamic = "force-dynamic";

export default async function NewDocumentPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  await requirePremiumAccess();
  const params = await searchParams;
  const rawType = params.type;
  const defaultDocType: DocumentType =
    rawType === "billing_note" || rawType === "receipt" ? rawType : "quotation";

  const [profile, customers, projects] = await Promise.all([
    getCurrentUserProfile(),
    getCustomersAction(),
    getProjectsWithTasksForDocumentsAction(),
  ]);

  return (
    <DocumentEditorClient
      profile={profile}
      initialCustomers={customers}
      projects={projects}
      defaultDocType={defaultDocType}
    />
  );
}
