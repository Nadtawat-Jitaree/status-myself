import { requirePremiumAccess } from "@/lib/subscription";
import { getCurrentUserProfile } from "@/app/actions/profile";
import {
  getCustomersAction,
  getProjectsWithTasksForDocumentsAction,
} from "@/app/actions/documents";
import { DocumentEditorClient } from "@/components/documents/DocumentEditorClient";
import type { DocumentType } from "@/lib/documents/types";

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
