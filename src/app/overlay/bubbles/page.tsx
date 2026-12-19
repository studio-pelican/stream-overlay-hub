"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { FloatingCommentBubbles } from "@/components/FloatingCommentBubbles";
import { DemoControlPanel } from "@/components/DemoControlPanel";
import { useUnifiedComments } from "@/hooks/useUnifiedComments";
import { useDemoComments } from "@/hooks/useDemoComments";

function BubblesOverlayContent() {
  const searchParams = useSearchParams();
  const isDemo = searchParams.get("demo") === "true";

  const live = useUnifiedComments({
    maxComments: 12,
    expireMs: 15000,
    enabled: !isDemo,
  });

  const demo = useDemoComments({
    enabled: isDemo,
    maxComments: 12,
    expireMs: 15000,
  });

  const comments = isDemo ? demo.comments : live.comments;
  const pinnedIds = isDemo ? demo.pinnedIds : live.pinnedIds;
  const handleBubbleClick = isDemo
    ? demo.handleBubbleClick
    : live.handleBubbleClick;

  return (
    <div className="relative w-screen h-screen overflow-hidden pointer-events-none select-none font-sans p-4 sm:p-6">
      {isDemo && (
        <DemoControlPanel
          title="吹き出しオーバーレイ (デモ)"
          onTriggerGift={demo.triggerManualGift}
        />
      )}
      <FloatingCommentBubbles
        comments={comments}
        pinnedIds={pinnedIds}
        onBubbleClick={handleBubbleClick}
      />
    </div>
  );
}

export default function BubblesOverlayPage() {
  return (
    <Suspense fallback={<div className="bg-transparent" />}>
      <BubblesOverlayContent />
    </Suspense>
  );
}
