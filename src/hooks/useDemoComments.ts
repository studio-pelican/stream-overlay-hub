"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import {
  trimCommentsWithPinned,
  filterExpiredWithPinned,
} from "@/hooks/useUnifiedComments";
import type { NormalizedComment, Gift } from "@/types/comment";

const DUMMY_POOL: Omit<NormalizedComment, "id" | "timestamp">[] = [
  {
    platform: "youtube",
    authorName: "ユーザーA",
    authorIcon: "https://api.dicebear.com/7.x/avataaars/svg?seed=A",
    message: "こんにちは！コメント表示のデモテストです。",
  },
  {
    platform: "twitcasting",
    authorName: "ユーザーB",
    authorIcon: "https://api.dicebear.com/7.x/avataaars/svg?seed=B",
    message: "ツイキャスからのコメントテスト",
  },
  {
    platform: "youtube",
    authorName: "ユーザーC",
    authorIcon: "https://api.dicebear.com/7.x/avataaars/svg?seed=C",
    message: "配信とても見やすいですね！✨",
  },
  {
    platform: "twitcasting",
    authorName: "ユーザーD",
    authorIcon: "https://api.dicebear.com/7.x/avataaars/svg?seed=D",
    message: "わこつです！配信楽しみに待ってました！",
  },
  {
    platform: "youtube",
    authorName: "ユーザーE",
    authorIcon: "https://api.dicebear.com/7.x/avataaars/svg?seed=E",
    message: "草草草ｗｗｗ",
  },
  {
    platform: "twitcasting",
    authorName: "ユーザーF",
    authorIcon: "https://api.dicebear.com/7.x/avataaars/svg?seed=F",
    message: "88888888888888888888",
  },
  {
    platform: "youtube",
    authorName: "長文テストユーザー",
    authorIcon: "https://api.dicebear.com/7.x/avataaars/svg?seed=Long",
    message:
      "これはとても長いコメントの折り返し・省略表示を確認するためのテストメッセージです。画面の端からはみ出さずに自動で折り返され、極端に長い場合は末尾が省略記号で丸められます。配信お疲れ様です！これからも応援しています！",
  },
];

const DUMMY_GIFTS: Omit<Gift, "id" | "createdAt">[] = [
  {
    message: "お茶どうぞ！🍵",
    item_image: "https://twitcasting.tv/img/item_tea.png",
    item_name: "お茶",
    item_mp: 10,
    user_name: "リスナーG",
    user_screen_name: "listener_g",
  },
  {
    message: "いつも応援してます！！",
    item_image: "https://twitcasting.tv/img/item_tea.png",
    item_name: "お茶爆100",
    item_mp: 100,
    user_name: "熱心なファン",
    user_screen_name: "super_fan",
  },
  {
    message: "大盤振る舞い！🎆",
    item_image: "https://twitcasting.tv/img/item_tea.png",
    item_name: "Super Chat ¥1,000",
    item_mp: 0,
    user_name: "スパチャ太郎",
    user_screen_name: "superchat_taro",
  },
];

interface UseDemoCommentsOptions {
  enabled: boolean;
  maxComments?: number;
  expireMs?: number;
}

/**
 * オーバーレイ画面のデモモード（?demo=true）時にダミーコメント・ダミーギフトを定期生成するフック。
 */
export function useDemoComments({
  enabled,
  maxComments = 12,
  expireMs = 15000,
}: UseDemoCommentsOptions) {
  const [comments, setComments] = useState<NormalizedComment[]>([]);
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());
  const pinnedIdsRef = useRef<Set<string>>(pinnedIds);

  useEffect(() => {
    pinnedIdsRef.current = pinnedIds;
  }, [pinnedIds]);

  const handleBubbleClick = useCallback((commentId: string) => {
    if (pinnedIdsRef.current.has(commentId)) {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        next.delete(commentId);
        return next;
      });
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } else {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        next.add(commentId);
        return next;
      });
    }
  }, []);

  const triggerManualGift = useCallback(() => {
    const template =
      DUMMY_GIFTS[Math.floor(Math.random() * DUMMY_GIFTS.length)];
    const isYouTube = template.item_name.startsWith("Super Chat");
    const giftComment: NormalizedComment = {
      id: `demo-gift-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      platform: isYouTube ? "youtube" : "twitcasting",
      authorName: template.user_name,
      authorIcon: isYouTube
        ? "https://api.dicebear.com/7.x/avataaars/svg?seed=SC"
        : template.item_image,
      message: isYouTube
        ? `${template.item_name}: ${template.message}`
        : `🎁 ${template.item_name} (${template.item_mp}MP): ${template.message}`,
      timestamp: Date.now(),
      isGift: true,
      giftInfo: {
        itemName: template.item_name,
        itemMp: template.item_mp,
        itemImage: template.item_image,
      },
    };

    setComments((prev) =>
      trimCommentsWithPinned(
        [...prev, giftComment],
        maxComments,
        pinnedIdsRef.current
      )
    );
  }, [maxComments]);

  useEffect(() => {
    if (!enabled) return;

    // 初期表示として1件すぐに出す
    const initialTemplate = DUMMY_POOL[0];
    setComments([
      {
        ...initialTemplate,
        id: `demo-init-${Date.now()}`,
        timestamp: Date.now(),
      },
    ]);

    const commentTimer = setInterval(() => {
      const template =
        DUMMY_POOL[Math.floor(Math.random() * DUMMY_POOL.length)];
      const newComment: NormalizedComment = {
        ...template,
        id: `demo-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        timestamp: Date.now(),
      };
      setComments((prev) =>
        trimCommentsWithPinned(
          [...prev, newComment],
          maxComments,
          pinnedIdsRef.current
        )
      );
    }, 3000);

    const giftTimer = setInterval(() => {
      triggerManualGift();
    }, 10000);

    const cleanupIntervalMs = Math.min(
      5000,
      Math.max(1000, Math.floor(expireMs / 3))
    );
    const expireTimer = setInterval(() => {
      const now = Date.now();
      setComments((prev) =>
        filterExpiredWithPinned(prev, now, expireMs, pinnedIdsRef.current)
      );
    }, cleanupIntervalMs);

    return () => {
      clearInterval(commentTimer);
      clearInterval(giftTimer);
      clearInterval(expireTimer);
    };
  }, [enabled, maxComments, expireMs, triggerManualGift]);

  return {
    comments,
    pinnedIds,
    handleBubbleClick,
    triggerManualGift,
  };
}
