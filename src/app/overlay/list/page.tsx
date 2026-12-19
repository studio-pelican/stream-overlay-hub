"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CommentList } from "@/components/CommentList";
import { DemoControlPanel } from "@/components/DemoControlPanel";
import { useUnifiedComments } from "@/hooks/useUnifiedComments";
import { useDemoComments } from "@/hooks/useDemoComments";

function ListOverlayContent() {
  const searchParams = useSearchParams();
  const isDemo = searchParams.get("demo") === "true";

  const live = useUnifiedComments({
    maxComments: 30,
    expireMs: 60000,
    enabled: !isDemo,
  });

  const demo = useDemoComments({
    enabled: isDemo,
    maxComments: 30,
    expireMs: 60000,
  });

  const comments = isDemo ? demo.comments : live.comments;

  return (
    <div className="relative w-screen h-screen overflow-hidden pointer-events-none select-none font-sans p-2.5 md:p-4 flex flex-col justify-end">
      {isDemo && (
        <DemoControlPanel
          title="リストオーバーレイ (デモ)"
          onTriggerGift={demo.triggerManualGift}
        />
      )}
      <CommentList comments={comments} />
    </div>
  );
}

export default function ListOverlayPage() {
  return (
    <Suspense fallback={<div className="bg-transparent" />}>
      <ListOverlayContent />
    </Suspense>
  );
}
