import { requirePremiumAccess } from "@/lib/subscription";
import { getDocumentsAction } from "@/app/actions/documents";
import { DocumentListClient } from "@/components/documents/DocumentListClient";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  await requirePremiumAccess();
  const docs = await getDocumentsAction();

  return <DocumentListClient initialDocs={docs} />;
}
