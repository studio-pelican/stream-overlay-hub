"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { GiftAlertOverlay } from "@/components/GiftAlertOverlay";
import { DemoControlPanel } from "@/components/DemoControlPanel";
import { useUnifiedComments } from "@/hooks/useUnifiedComments";
import { useDemoComments } from "@/hooks/useDemoComments";
import {
  unlockAudioContext,
  type GiftSoundPreset,
} from "@/utils/soundEffects";

function AlertOverlayContent() {
  const searchParams = useSearchParams();
  const isDemo = searchParams.get("demo") === "true";

  const live = useUnifiedComments({
    maxComments: 30,
    expireMs: 30000,
    enabled: !isDemo,
  });

  const demo = useDemoComments({
    enabled: isDemo,
    maxComments: 30,
    expireMs: 30000,
  });

  const [alertImage, setAlertImage] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [soundPreset, setSoundPreset] = useState<GiftSoundPreset>("sparkle");
  const [soundVolume, setSoundVolume] = useState(0.7);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const loadAlertSettings = () => {
      setAlertImage(localStorage.getItem("gift_alert_image") || "");
      setAlertMessage(localStorage.getItem("gift_alert_message") || "");

      const savedPreset = localStorage.getItem(
        "gift_alert_sound_preset"
      ) as GiftSoundPreset | null;
      if (savedPreset) {
        setSoundPreset(savedPreset);
      }

      const savedVolume = localStorage.getItem("gift_alert_sound_volume");
      if (savedVolume !== null) {
        const parsed = Number(savedVolume);
        if (!Number.isNaN(parsed)) {
          setSoundVolume(Math.min(1, Math.max(0, parsed / 100)));
        }
      }
    };

    loadAlertSettings();

    const handleStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === "gift_alert_image" ||
        e.key === "gift_alert_message" ||
        e.key === "gift_alert_sound_preset" ||
        e.key === "gift_alert_sound_volume"
      ) {
        loadAlertSettings();
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  // ブラウザの自動再生制限を解除するため、ユーザー操作時に AudioContext を有効化
  useEffect(() => {
    const handleUserGesture = () => {
      void unlockAudioContext();
    };
    window.addEventListener("pointerdown", handleUserGesture, { passive: true });
    window.addEventListener("keydown", handleUserGesture, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleUserGesture);
      window.removeEventListener("keydown", handleUserGesture);
    };
  }, []);

  const comments = isDemo ? demo.comments : live.comments;
  const gifts = useMemo(() => comments.filter((c) => c.isGift), [comments]);

  return (
    <div className="relative w-screen h-screen overflow-hidden pointer-events-none select-none font-sans">
      {isDemo && (
        <DemoControlPanel
          title="ギフトアラート (デモ)"
          onTriggerGift={demo.triggerManualGift}
          showAudioControl
        />
      )}
      <GiftAlertOverlay
        gifts={gifts}
        alertImage={alertImage}
        alertMessage={alertMessage}
        displayDurationMs={6000}
        soundPreset={soundPreset}
        soundVolume={soundVolume}
      />
    </div>
  );
}

export default function AlertOverlayPage() {
  return (
    <Suspense fallback={<div className="bg-transparent" />}>
      <AlertOverlayContent />
    </Suspense>
  );
}
