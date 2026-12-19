"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Pin } from "lucide-react";
import type { NormalizedComment } from "@/types/comment";

interface FloatingCommentBubblesProps {
  comments: NormalizedComment[];
  pinnedIds?: Set<string>;
  onBubbleClick?: (commentId: string) => void;
}

interface BubblePosition {
  x: number;
  y: number;
  tailSide: "left" | "right";
}

/**
 * 既存の吹き出しと重なりにくいランダム座標（0〜100%）を算出します。
 * 親コンテナ内で `left: x%`, `top: y%`, `translate(-x%, -y%)` と組み合わせることで、
 * 吹き出しのサイズに関わらず必ず画面内に収まります。
 */
function pickBubblePosition(existing: BubblePosition[]): BubblePosition {
  const candidates = 10;
  let bestX = Math.random() * 100;
  let bestY = Math.random() * 100;
  let bestMinDist = -1;

  for (let i = 0; i < candidates; i++) {
    const cx = Math.random() * 100;
    const cy = Math.random() * 100;

    if (existing.length === 0) {
      bestX = cx;
      bestY = cy;
      break;
    }

    let minDist = Infinity;
    for (const pos of existing) {
      const dx = cx - pos.x;
      const dy = cy - pos.y;
      const dist = dx * dx + dy * dy;
      if (dist < minDist) {
        minDist = dist;
      }
    }

    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      bestX = cx;
      bestY = cy;
    }
  }

  return {
    x: bestX,
    y: bestY,
    tailSide: bestX < 50 ? "left" : "right",
  };
}

/**
 * 画面上のランダムな位置に吹き出し形式でコメントを表示するオーバーレイコンポーネント。
 * 長いコメントは幅上限で折り返され、極端に長いコメントは省略記号（...）で省略されます。
 */
export function FloatingCommentBubbles({
  comments,
  pinnedIds,
  onBubbleClick,
}: FloatingCommentBubblesProps) {
  const [positions, setPositions] = useState<Record<string, BubblePosition>>(
    {}
  );

  useEffect(() => {
    setPositions((prev) => {
      const activeIds = new Set(comments.map((c) => c.id));
      let changed = false;
      const next: Record<string, BubblePosition> = {};

      // 現在表示中のコメントの位置を維持
      for (const id of Object.keys(prev)) {
        if (activeIds.has(id)) {
          next[id] = prev[id];
        } else {
          changed = true;
        }
      }

      // 新規コメントにランダム位置を割り当て
      for (const comment of comments) {
        if (!next[comment.id]) {
          next[comment.id] = pickBubblePosition(Object.values(next));
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [comments]);

  return (
    <div className="relative w-full h-full">
      <AnimatePresence>
        {comments.map((comment) => {
          const pos = positions[comment.id];
          if (!pos) return null;

          const isGift = Boolean(comment.isGift);
          const isPinned = Boolean(pinnedIds?.has(comment.id));

          return (
            <div
              key={comment.id}
              className={`absolute pointer-events-none ${isPinned ? "z-20" : "z-10"}`}
              style={{
                left: `${pos.x}%`,
                top: `${pos.y}%`,
                transform: `translate(-${pos.x}%, -${pos.y}%)`,
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.75, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.85, y: -8 }}
                transition={{ type: "spring", stiffness: 420, damping: 26 }}
                className="relative w-max max-w-[min(84vw,26rem)] pb-2"
              >
                {/* 吹き出し本体（クリックで固定／もう一度クリックで消去） */}
                <button
                  type="button"
                  onClick={() => onBubbleClick?.(comment.id)}
                  aria-pressed={isPinned}
                  title={
                    isPinned
                      ? "固定中（クリックで消去）"
                      : "クリックで画面に固定"
                  }
                  className={`pointer-events-auto cursor-pointer text-left w-full relative flex items-start gap-3 px-4 py-3 rounded-2xl bg-black/85 backdrop-blur-md shadow-xl border transition-colors ${
                    isPinned
                      ? isGift
                        ? "border-yellow-300 ring-2 ring-yellow-400/40 shadow-yellow-500/30"
                        : "border-cyan-400/90 ring-2 ring-cyan-400/30 shadow-cyan-500/25"
                      : isGift
                        ? "border-yellow-400/70 hover:border-yellow-300 shadow-yellow-500/20"
                        : "border-white/20 hover:border-white/45"
                  }`}
                  style={{
                    textShadow: "0 1px 2px rgba(0,0,0,0.8)",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={comment.authorIcon}
                    alt=""
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-neutral-900 flex-shrink-0 object-cover border mt-0.5 ${
                      isGift
                        ? "border-yellow-400 p-0.5 bg-yellow-400/20"
                        : "border-white/20"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span
                        className={`font-semibold text-sm sm:text-base truncate leading-none ${
                          isGift ? "text-yellow-300 font-bold" : "text-slate-200"
                        }`}
                      >
                        {comment.authorName}
                      </span>
                      {isGift && (
                        <span className="text-xs px-2 py-0.5 rounded font-bold uppercase tracking-wider leading-none bg-yellow-500 text-black shadow-sm flex-shrink-0">
                          GIFT 🎁
                        </span>
                      )}
                      {isPinned && (
                        <Pin
                          className={`w-3.5 h-3.5 ml-auto flex-shrink-0 ${
                            isGift ? "text-yellow-300" : "text-cyan-300"
                          }`}
                          aria-label="固定中"
                        />
                      )}
                    </div>
                    <p
                      className={`text-lg sm:text-xl font-medium leading-snug break-words [overflow-wrap:anywhere] line-clamp-4 ${
                        isGift ? "text-yellow-100" : "text-white"
                      }`}
                    >
                      {comment.message}
                    </p>
                  </div>
                </button>

                {/* 吹き出しのしっぽ */}
                <div
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 rotate-45 -mt-2 bg-black/85 border-r border-b transition-colors ${
                    pos.tailSide === "left" ? "ml-7" : "ml-auto mr-7"
                  } ${
                    isPinned
                      ? isGift
                        ? "border-yellow-300"
                        : "border-cyan-400/90"
                      : isGift
                        ? "border-yellow-400/70"
                        : "border-white/20"
                  }`}
                />
              </motion.div>
            </div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
