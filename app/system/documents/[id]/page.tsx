import { notFound } from "next/navigation";
import { requirePremiumAccess } from "@/features/billing/lib/subscription";
import { getCurrentUserProfile } from "@/features/profile/actions/profile";
import {
  getCustomersAction,
  getDocumentByIdAction,
  getProjectsWithTasksForDocumentsAction,
} from "@/features/documents/actions/documents";
import { DocumentEditorClient } from "@/features/documents/components/documents/DocumentEditorClient";

export const dynamic = "force-dynamic";

export default async function EditDocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePremiumAccess();
  const { id } = await params;

  const [doc, profile, customers, projects] = await Promise.all([
    getDocumentByIdAction(id),
    getCurrentUserProfile(),
    getCustomersAction(),
    getProjectsWithTasksForDocumentsAction(),
  ]);

  if (!doc) {
    notFound();
  }

  return (
    <DocumentEditorClient
      key={`${doc.id}-${doc.updated_at}`}
      profile={profile}
      initialDoc={doc}
      initialCustomers={customers}
      projects={projects}
      defaultDocType={doc.doc_type}
    />
  );
}
