"use client";

import { motion, AnimatePresence } from "framer-motion";
import type { NormalizedComment } from "@/types/comment";

interface CommentListProps {
  comments: NormalizedComment[];
}

/**
 * 画面幅いっぱいにコメントを表示する共通リストコンポーネント。
 * プラットフォーム（YouTube / TwitCasting）による見た目の差異をなくし、黒背景で統一しています。
 */
export function CommentList({ comments }: CommentListProps) {
  return (
    <div className="w-full flex flex-col gap-2 overflow-hidden justify-end">
      <AnimatePresence initial={false}>
        {comments.map((comment) => (
          <motion.div
            key={comment.id}
            initial={{ opacity: 0, y: 25, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
            transition={{ type: "spring", stiffness: 450, damping: 25 }}
            className={`w-full flex gap-3 items-center p-3 sm:p-3.5 rounded-2xl bg-black/80 backdrop-blur-md shadow-lg border ${
              comment.isGift
                ? "border-yellow-500/50 shadow-yellow-500/20"
                : "border-white/15"
            }`}
            style={{
              textShadow: "0 1px 2px rgba(0,0,0,0.8)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={comment.authorIcon}
              alt=""
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-neutral-900 flex-shrink-0 object-cover border ${
                comment.isGift
                  ? "border-yellow-400 p-0.5 bg-yellow-400/20"
                  : "border-white/15"
              }`}
            />
            <div className="flex-1 min-w-0 flex flex-col justify-center">
              <div className="flex items-center gap-2 mb-0.5">
                <span
                  className={`font-semibold text-lg sm:text-xl opacity-90 truncate leading-none ${
                    comment.isGift ? "text-yellow-300 font-bold" : "text-slate-100"
                  }`}
                >
                  {comment.authorName}
                </span>
                {comment.isGift && (
                  <span className="text-sm px-2 py-0.5 rounded font-bold uppercase tracking-wider leading-none bg-yellow-500 text-black shadow-sm">
                    GIFT 🎁
                  </span>
                )}
              </div>
              <p
                className={`text-2xl sm:text-3xl shadow-sm break-words leading-snug font-medium ${
                  comment.isGift ? "text-yellow-100" : "text-white"
                }`}
              >
                {comment.message}
              </p>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
