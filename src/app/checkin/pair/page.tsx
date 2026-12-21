import { Suspense } from "react";
import { PairDeviceClient } from "@/components/checkin/pair-device-client";

export const metadata = { title: "Pair device" };

export default function PairDevicePage() {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center text-sm text-slate-500">Loading…</div>}>
      <PairDeviceClient />
    </Suspense>
  );
}
