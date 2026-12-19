"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { isAudioUnlocked, unlockAudioContext } from "@/utils/soundEffects";

interface DemoControlPanelProps {
  title: string;
  onTriggerGift: () => void;
  showAudioControl?: boolean;
}

/**
 * ?demo=true で開かれたオーバーレイ画面の右上に表示するデモ用コントロールパネル。
 */
export function DemoControlPanel({
  title,
  onTriggerGift,
  showAudioControl = false,
}: DemoControlPanelProps) {
  const [audioReady, setAudioReady] = useState(false);

  useEffect(() => {
    if (!showAudioControl) return;

    const syncAudioState = () => {
      setAudioReady(isAudioUnlocked());
    };

    syncAudioState();
    const timer = setInterval(syncAudioState, 500);
    return () => clearInterval(timer);
  }, [showAudioControl]);

  const handleUnlockAudio = async () => {
    const unlocked = await unlockAudioContext();
    setAudioReady(unlocked);
  };

  const handleTriggerClick = () => {
    if (showAudioControl) {
      void unlockAudioContext().then((unlocked) => {
        if (unlocked) setAudioReady(true);
      });
    }
    onTriggerGift();
  };

  return (
    <div className="pointer-events-auto absolute top-4 right-4 z-30 bg-slate-900/90 border border-slate-700/80 rounded-xl p-3 shadow-xl backdrop-blur-md flex flex-col gap-1.5 max-w-xs">
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
        <h1 className="text-xs font-bold text-slate-200">{title}</h1>
      </div>
      <p className="text-[10px] text-slate-400 leading-tight">
        デモモード（コメント3秒毎・ギフト10秒毎）でプレビュー中
      </p>
      {showAudioControl &&
        (audioReady ? (
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium pt-0.5">
            <Volume2 className="w-3.5 h-3.5" />
            効果音 ON（準備完了）
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleUnlockAudio()}
            className="mt-0.5 bg-amber-500/90 hover:bg-amber-400 text-slate-950 text-xs font-bold py-1.5 px-3 rounded-lg transition-all shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <VolumeX className="w-3.5 h-3.5" />
            クリックして効果音を有効化
          </button>
        ))}
      <button
        type="button"
        onClick={handleTriggerClick}
        className="mt-0.5 bg-pink-600/80 hover:bg-pink-600 text-white text-xs font-medium py-1.5 px-3 rounded-lg transition-all shadow-md active:scale-95 cursor-pointer"
      >
        🎁 テストギフトを追加
      </button>
    </div>
  );
}
