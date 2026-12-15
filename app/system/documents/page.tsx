import { requirePremiumAccess } from "@/features/billing/lib/subscription";
import { getDocumentsAction } from "@/features/documents/actions/documents";
import { DocumentListClient } from "@/features/documents/components/documents/DocumentListClient";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  await requirePremiumAccess();
  const docs = await getDocumentsAction();

  return <DocumentListClient initialDocs={docs} />;
}
