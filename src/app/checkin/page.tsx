import { Suspense } from "react";
import { CheckinClient } from "@/components/checkin/checkin-client";

export const metadata = { title: "Check in" };

export default function CheckinPage() {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center text-sm text-slate-500">Loading check-in…</div>}>
      <CheckinClient />
    </Suspense>
  );
}
