import { notFound } from "next/navigation";
import { getSharedDocumentAction } from "@/app/actions/documents";
import { SharedDocumentClient } from "@/components/documents/SharedDocumentClient";

export const dynamic = "force-dynamic";

export default async function SharedDocumentPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const doc = await getSharedDocumentAction(token);

  if (!doc) {
    notFound();
  }

  return <SharedDocumentClient doc={doc} />;
}
