"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { MemoOverlay } from "@/components/MemoOverlay";

function MemoOverlayContent() {
  const searchParams = useSearchParams();
  const isDemo = searchParams.get("demo") === "true";

  return (
    <div className="relative w-screen h-screen overflow-hidden font-sans">
      <MemoOverlay isDemo={isDemo} />
    </div>
  );
}

export default function MemoOverlayPage() {
  return (
    <Suspense fallback={<div className="bg-transparent" />}>
      <MemoOverlayContent />
    </Suspense>
  );
}
