"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Gift as GiftIcon, Sparkles } from "lucide-react";
import { playGiftSound, type GiftSoundPreset } from "@/utils/soundEffects";
import type { NormalizedComment } from "@/types/comment";

interface GiftAlertOverlayProps {
  gifts: NormalizedComment[];
  alertImage: string;
  alertMessage: string;
  displayDurationMs?: number;
  soundPreset?: GiftSoundPreset;
  soundVolume?: number;
}

const DEFAULT_ALERT_MESSAGE = "応援ありがとうございます！🎉";

/**
 * YouTubeのスーパーチャットやツイキャスのギフト（お茶爆等）を検知した際に、
 * 設定された画像とメッセージを一定時間オーバーレイ表示するコンポーネント。
 * 複数のギフトが連続した場合はキューで順番に表示します。
 */
export function GiftAlertOverlay({
  gifts,
  alertImage,
  alertMessage,
  displayDurationMs = 6000,
  soundPreset = "sparkle",
  soundVolume = 0.7,
}: GiftAlertOverlayProps) {
  const [queue, setQueue] = useState<NormalizedComment[]>([]);
  const [activeGift, setActiveGift] = useState<NormalizedComment | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const soundPresetRef = useRef<GiftSoundPreset>(soundPreset);
  const soundVolumeRef = useRef<number>(soundVolume);

  useEffect(() => {
    soundPresetRef.current = soundPreset;
    soundVolumeRef.current = soundVolume;
  }, [soundPreset, soundVolume]);

  // 新着ギフトをキューへ積む
  useEffect(() => {
    const newGifts = gifts.filter((g) => g.isGift && !seenIdsRef.current.has(g.id));
    if (newGifts.length === 0) return;

    newGifts.forEach((g) => seenIdsRef.current.add(g.id));
    setQueue((prev) => [...prev, ...newGifts]);
  }, [gifts]);

  // キューから1件ずつ取り出して一定時間表示
  useEffect(() => {
    if (activeGift || queue.length === 0) return;

    const [nextGift, ...rest] = queue;
    setActiveGift(nextGift);
    setQueue(rest);
  }, [activeGift, queue]);

  useEffect(() => {
    if (!activeGift) return;

    void playGiftSound(soundPresetRef.current, soundVolumeRef.current);

    const timer = setTimeout(() => {
      setActiveGift(null);
    }, displayDurationMs);

    return () => clearTimeout(timer);
  }, [activeGift, displayDurationMs]);

  const resolvedMessage = alertMessage.trim() || DEFAULT_ALERT_MESSAGE;

  return (
    <div className="relative w-full h-full flex items-center justify-center p-4 sm:p-6">
      <AnimatePresence mode="wait">
        {activeGift && (
          <motion.div
            key={activeGift.id}
            initial={{ opacity: 0, scale: 0.75, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -16 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
            className="w-full max-w-lg p-2 sm:p-3 flex flex-col items-center text-center gap-2.5"
            style={{
              textShadow:
                "0 2px 8px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.9)",
            }}
          >
            {/* 設定画像またはデフォルトアイコン */}
            <motion.div
              initial={{ scale: 0.8, rotate: -4 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 18, delay: 0.05 }}
              className="relative flex items-center justify-center"
            >
              {alertImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={alertImage}
                  alt="ギフトアラート画像"
                  className="w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 object-contain drop-shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
                />
              ) : (
                <div className="w-44 h-44 sm:w-56 sm:h-56 flex items-center justify-center">
                  <GiftIcon className="w-36 h-36 sm:w-44 sm:h-44 text-yellow-300 drop-shadow-[0_8px_24px_rgba(0,0,0,0.6)]" />
                </div>
              )}
            </motion.div>

            {/* ちょっとした設定メッセージ */}
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-yellow-300 text-sm sm:text-base font-bold tracking-wide uppercase">
                <Sparkles className="w-4 h-4" />
                {activeGift.platform === "youtube" ? "YouTube Super Chat" : "TwitCasting Gift"}
              </div>
              <p className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-yellow-200 leading-tight break-words">
                {resolvedMessage}
              </p>
            </div>

            {/* 送信者情報・ギフト詳細 */}
            <div className="w-full px-2 py-1 flex items-center justify-center gap-3 text-left">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeGift.authorIcon}
                alt=""
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex-shrink-0 object-cover drop-shadow-md"
              />
              <div className="min-w-0 max-w-full">
                <p className="text-base sm:text-lg font-bold text-yellow-300 truncate">
                  {activeGift.authorName}
                </p>
                <p className="text-base sm:text-lg text-white font-medium break-words line-clamp-2 leading-snug">
                  {activeGift.message}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
