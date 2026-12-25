"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GripHorizontal, X } from "lucide-react";

export interface OverlayMemo {
  id: string;
  x: number;
  y: number;
  text: string;
  zIndex: number;
}

interface MemoOverlayProps {
  isDemo?: boolean;
}

const STORAGE_KEY = "overlay_memos";
const DEFAULT_MEMO_WIDTH = 260;
const DEFAULT_MEMO_HEIGHT = 140;

const DEMO_INITIAL_MEMOS: OverlayMemo[] = [
  {
    id: "demo-memo-1",
    x: 80,
    y: 90,
    text: "配信メモのサンプルです📝\nここをクリックして文字を編集できます。",
    zIndex: 1,
  },
  {
    id: "demo-memo-2",
    x: 380,
    y: 160,
    text: "上部のバーをドラッグして移動\n左上の赤い×ボタンで削除できます！",
    zIndex: 2,
  },
];

function clampPosition(x: number, y: number, width = DEFAULT_MEMO_WIDTH, height = DEFAULT_MEMO_HEIGHT) {
  if (typeof window === "undefined") return { x, y };
  const maxX = Math.max(8, window.innerWidth - width - 8);
  const maxY = Math.max(8, window.innerHeight - height - 8);
  return {
    x: Math.max(8, Math.min(x, maxX)),
    y: Math.max(8, Math.min(y, maxY)),
  };
}

/**
 * 画面上の何もない部分をクリックして作成でき、直接入力・ドラッグ移動・ダブルクリック削除ができる
 * 配信用メモオーバーレイコンポーネント。
 */
export function MemoOverlay({ isDemo = false }: MemoOverlayProps) {
  const [memos, setMemos] = useState<OverlayMemo[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [focusTargetId, setFocusTargetId] = useState<string | null>(null);

  const dragStateRef = useRef<{
    id: string;
    startPointerX: number;
    startPointerY: number;
    startMemoX: number;
    startMemoY: number;
    elementWidth: number;
    elementHeight: number;
  } | null>(null);

  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  // 初期読み込み（本番モードは LocalStorage、デモモードはサンプル初期値）
  useEffect(() => {
    if (isDemo) {
      setMemos(DEMO_INITIAL_MEMOS);
      setIsLoaded(true);
      return;
    }

    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMemos(parsed);
        }
      }
    } catch (err) {
      console.error("Failed to load memos:", err);
    }
    setIsLoaded(true);
  }, [isDemo]);

  // 本番モード時の LocalStorage 永続化
  useEffect(() => {
    if (isDemo || !isLoaded || typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memos));
    } catch (err) {
      console.error("Failed to save memos:", err);
    }
  }, [memos, isDemo, isLoaded]);

  // 新規作成したメモのテキストエリアへ自動フォーカス
  useEffect(() => {
    if (!focusTargetId) return;
    const el = textareaRefs.current[focusTargetId];
    if (el) {
      el.focus();
      setFocusTargetId(null);
    }
  }, [focusTargetId, memos]);

  // テキストエリアの高さを内容に合わせて自動調整
  useEffect(() => {
    for (const memo of memos) {
      const el = textareaRefs.current[memo.id];
      if (el) {
        el.style.height = "auto";
        el.style.height = `${Math.max(56, el.scrollHeight)}px`;
      }
    }
  }, [memos]);

  // ドラッグ中のグローバルポインターイベント監視
  useEffect(() => {
    const handlePointerMove = (e: globalThis.PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      const dx = e.clientX - drag.startPointerX;
      const dy = e.clientY - drag.startPointerY;
      const { x, y } = clampPosition(
        drag.startMemoX + dx,
        drag.startMemoY + dy,
        drag.elementWidth,
        drag.elementHeight
      );

      setMemos((prev) =>
        prev.map((m) => (m.id === drag.id ? { ...m, x, y } : m))
      );
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, []);

  const handleBackgroundClick = (e: MouseEvent<HTMLDivElement>) => {
    // 画面上の何もない部分（コンテナ自身）がクリックされた場合のみ新規作成
    if (e.target !== e.currentTarget) return;

    const { x, y } = clampPosition(e.clientX - 24, e.clientY - 20);
    const maxZ = memos.reduce((max, m) => Math.max(max, m.zIndex), 0);
    const newId = `memo-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    setMemos((prev) => [
      ...prev,
      {
        id: newId,
        x,
        y,
        text: "",
        zIndex: maxZ + 1,
      },
    ]);
    setFocusTargetId(newId);
  };

  const handleMemoPointerDown = (
    e: PointerEvent<HTMLDivElement>,
    memo: OverlayMemo
  ) => {
    // 左クリック（またはタッチ）のみドラッグ開始
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();

    const rect = e.currentTarget.getBoundingClientRect();
    dragStateRef.current = {
      id: memo.id,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      startMemoX: memo.x,
      startMemoY: memo.y,
      elementWidth: rect.width || DEFAULT_MEMO_WIDTH,
      elementHeight: rect.height || DEFAULT_MEMO_HEIGHT,
    };

    // 触ったメモを最前面に移動
    const maxZ = memos.reduce((max, m) => Math.max(max, m.zIndex), 0);
    if (memo.zIndex <= maxZ) {
      setMemos((prev) =>
        prev.map((m) => (m.id === memo.id ? { ...m, zIndex: maxZ + 1 } : m))
      );
    }
  };

  const handleTextChange = (id: string, text: string) => {
    setMemos((prev) => prev.map((m) => (m.id === id ? { ...m, text } : m)));
  };

  const handleDeleteMemo = (id: string) => {
    setMemos((prev) => prev.filter((m) => m.id !== id));
  };

  return (
    <div
      onClick={handleBackgroundClick}
      className="relative w-full h-full pointer-events-auto select-none cursor-crosshair"
    >
      <AnimatePresence>
        {memos.map((memo) => (
          <motion.div
            key={memo.id}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.15 }}
            onPointerDown={(e) => handleMemoPointerDown(e, memo)}
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${memo.x}px`,
              top: `${memo.y}px`,
              zIndex: memo.zIndex,
              textShadow: "0 1px 2px rgba(0,0,0,0.8)",
            }}
            className="absolute w-64 sm:w-72 rounded-2xl bg-black/80 backdrop-blur-md border border-white/25 hover:border-white/45 shadow-2xl cursor-grab active:cursor-grabbing flex flex-col overflow-hidden group"
          >
            {/* タイトルバー（左上に赤丸の閉じるボタン） */}
            <div className="relative flex items-center justify-center px-3 py-2 bg-white/5 border-b border-white/10">
              <button
                type="button"
                aria-label="メモを削除"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteMemo(memo.id);
                }}
                className="absolute left-3 w-3.5 h-3.5 rounded-full bg-red-500 hover:bg-red-400 active:scale-90 transition-all flex items-center justify-center cursor-pointer shadow-sm group/close"
              >
                <X className="w-2.5 h-2.5 text-red-950 stroke-[3] opacity-75 group-hover/close:opacity-100" />
              </button>
              <GripHorizontal className="w-4 h-4 text-slate-400 group-hover:text-slate-200 transition-colors" />
            </div>

            {/* テキスト入力エリア */}
            <div className="p-3">
              <textarea
                ref={(el) => {
                  textareaRefs.current[memo.id] = el;
                }}
                value={memo.text}
                onChange={(e) => handleTextChange(memo.id, e.target.value)}
                onPointerDown={(e) => e.stopPropagation()}
                placeholder="メモを入力..."
                rows={2}
                className="w-full bg-transparent text-white placeholder:text-slate-400 text-lg sm:text-xl font-medium leading-snug resize-none outline-none overflow-hidden select-text cursor-text"
              />
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
