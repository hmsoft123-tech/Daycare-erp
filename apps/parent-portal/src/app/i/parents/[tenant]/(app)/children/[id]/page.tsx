import { Suspense } from "react";
import { ChildProfile } from "@/components/api/ChildProfile";

type Props = { params: Promise<{ id: string }> };

export default async function ChildProfilePage({ params }: Props) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Loading profile…</div>}>
      <ChildProfile childId={id} />
    </Suspense>
  );
}
