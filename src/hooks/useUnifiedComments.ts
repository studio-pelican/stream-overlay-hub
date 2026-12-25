"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useYouTubeChat } from "@/hooks/useYouTubeChat";
import { useTwitCastingChat } from "@/hooks/useTwitCastingChat";
import type { NormalizedComment, Gift } from "@/types/comment";

interface UseUnifiedCommentsOptions {
  /** 保持する最大コメント数（デフォルト: 30） */
  maxComments?: number;
  /** コメントを自動消去するまでのミリ秒（デフォルト: 60000） */
  expireMs?: number;
  /** API接続を有効にするか（デモモード時は false、デフォルト: true） */
  enabled?: boolean;
}

/**
 * ピン留めされたコメントを保護しつつ、最大件数を超えた古い未固定コメントを削除します。
 */
export function trimCommentsWithPinned(
  comments: NormalizedComment[],
  maxComments: number,
  pinnedIds: Set<string>
): NormalizedComment[] {
  if (comments.length <= maxComments) return comments;

  let excess = comments.length - maxComments;
  return comments.filter((c) => {
    if (excess > 0 && !pinnedIds.has(c.id)) {
      excess -= 1;
      return false;
    }
    return true;
  });
}

/**
 * ピン留めされたコメントを保護しつつ、有効期限切れのコメントを除外します。
 */
export function filterExpiredWithPinned(
  comments: NormalizedComment[],
  now: number,
  expireMs: number,
  pinnedIds: Set<string>
): NormalizedComment[] {
  return comments.filter(
    (c) => pinnedIds.has(c.id) || now - c.timestamp < expireMs
  );
}

/**
 * YouTube Live・TwitCasting のコメントおよびギフト（WebSocket / テストイベント）を
 * 統合して管理するカスタムフック。
 */
export function useUnifiedComments(options: UseUnifiedCommentsOptions = {}) {
  const { maxComments = 30, expireMs = 60000, enabled = true } = options;

  const [unifiedComments, setUnifiedComments] = useState<NormalizedComment[]>([]);
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());
  const [ytId, setYtId] = useState("");
  const [tcId, setTcId] = useState("");
  const [keys, setKeys] = useState({ ytKey: "", tcToken: "" });

  const seenIdsRef = useRef<Set<string>>(new Set());
  const pinnedIdsRef = useRef<Set<string>>(pinnedIds);

  useEffect(() => {
    pinnedIdsRef.current = pinnedIds;
  }, [pinnedIds]);

  /**
   * 未固定のコメントをクリックすると固定し、固定中のコメントをもう一度クリックすると削除します。
   */
  const handleBubbleClick = useCallback((commentId: string) => {
    if (pinnedIdsRef.current.has(commentId)) {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        next.delete(commentId);
        return next;
      });
      setUnifiedComments((prev) => prev.filter((c) => c.id !== commentId));
    } else {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        next.add(commentId);
        return next;
      });
    }
  }, []);

  const addGiftComment = useCallback(
    (gift: Gift & { user_image?: string }) => {
      const giftComment: NormalizedComment = {
        id: `gift-${gift.id}`,
        platform: "twitcasting",
        authorName: gift.user_name,
        authorIcon:
          gift.user_image ||
          gift.item_image ||
          "https://twitcasting.tv/img/item_tea.png",
        message: `${gift.item_name} (${gift.item_mp}MP) をプレゼント！ ${gift.message ? `「${gift.message}」` : ""}`,
        timestamp: Date.now(),
        isGift: true,
        giftInfo: {
          itemName: gift.item_name,
          itemMp: gift.item_mp,
          itemImage: gift.item_image,
        },
      };

      setUnifiedComments((prev) =>
        trimCommentsWithPinned(
          [...prev, giftComment],
          maxComments,
          pinnedIdsRef.current
        )
      );
    },
    [maxComments]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const loadSettings = () => {
      const savedYtId = localStorage.getItem("yt_video_id") || "";
      const savedTcId = localStorage.getItem("tc_screen_id") || "";
      const tcToken = localStorage.getItem("tc_access_token") || "";

      setYtId(savedYtId);
      setTcId(savedTcId);
      setKeys({
        ytKey: process.env.NEXT_PUBLIC_YOUTUBE_API_KEY || "",
        tcToken,
      });
    };

    loadSettings();

    // 他タブ（設定画面等）での設定変更およびダミーテスト通知（ギフト・コメント）の監視
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "twitcast_dummy_event" && e.newValue) {
        try {
          const dummyGift = JSON.parse(e.newValue);
          addGiftComment(dummyGift);
          localStorage.removeItem("twitcast_dummy_event");
        } catch (err) {
          console.error(err);
        }
      } else if (
        !e.key || // clear時
        e.key === "yt_video_id" ||
        e.key === "tc_screen_id" ||
        e.key === "tc_access_token"
      ) {
        loadSettings();
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [addGiftComment]);

  const yt = useYouTubeChat(enabled ? ytId : null, enabled ? keys.ytKey : null);
  const tc = useTwitCastingChat(enabled ? tcId : null, enabled ? keys.tcToken : null);

  // コメントの統合と更新
  useEffect(() => {
    const incoming = [...yt.comments, ...tc.comments].sort(
      (a, b) => a.timestamp - b.timestamp
    );
    const novel = incoming.filter((c) => !seenIdsRef.current.has(c.id));

    if (novel.length > 0) {
      setUnifiedComments((prev) =>
        trimCommentsWithPinned(
          [...prev, ...novel],
          maxComments,
          pinnedIdsRef.current
        )
      );
      novel.forEach((c) => seenIdsRef.current.add(c.id));
    }
  }, [yt.comments, tc.comments, maxComments]);

  // 古いコメントの自動消去（ピン留め中のものは除外）
  useEffect(() => {
    const intervalMs = Math.min(5000, Math.max(1000, Math.floor(expireMs / 3)));
    const timer = setInterval(() => {
      const now = Date.now();
      setUnifiedComments((prev) =>
        filterExpiredWithPinned(prev, now, expireMs, pinnedIdsRef.current)
      );
    }, intervalMs);
    return () => clearInterval(timer);
  }, [expireMs]);

  // ツイキャス公式 Gifts API（リアルタイムギフト取得ポーリング）
  useEffect(() => {
    if (!enabled || !keys.tcToken) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let isSubscribed = true;
    let lastSliceId: number | null = null;

    const pollGifts = async () => {
      if (!isSubscribed) return;

      try {
        const url = new URL("https://apiv2.twitcasting.tv/gifts");
        url.searchParams.set(
          "slice_id",
          lastSliceId !== null ? String(lastSliceId) : "-1"
        );

        const res = await fetch(url.toString(), {
          headers: {
            Accept: "application/json",
            "X-Api-Version": "2.0",
            Authorization: `Bearer ${keys.tcToken}`,
          },
        });

        if (res.ok) {
          const data: {
            slice_id?: number;
            gifts?: Array<{
              id: number;
              message?: string;
              item_image?: string;
              item_name?: string;
              item_mp?: number;
              user_image?: string;
              user_name?: string;
              user_screen_name?: string;
              user_screen_id?: string;
            }>;
          } = await res.json();

          // 初回フェッチ（lastSliceId === null）は直近の過去ギフトを除外するため slice_id のみ記録する
          if (lastSliceId !== null && Array.isArray(data.gifts)) {
            for (const item of data.gifts) {
              const giftId = `tc-gift-${item.id}`;
              if (seenIdsRef.current.has(giftId)) continue;
              seenIdsRef.current.add(giftId);

              addGiftComment({
                id: String(item.id),
                message: item.message || "",
                item_image:
                  item.item_image || "https://twitcasting.tv/img/item_tea.png",
                item_name: item.item_name || "アイテム",
                item_mp: item.item_mp ?? 0,
                user_name: item.user_name || "リスナー",
                user_screen_name:
                  item.user_screen_name || item.user_screen_id || "",
                user_image: item.user_image,
                createdAt: Date.now(),
              });
            }
          }

          if (typeof data.slice_id === "number") {
            lastSliceId = data.slice_id;
          }
          if (Array.isArray(data.gifts) && data.gifts.length > 0) {
            const maxGiftId = Math.max(...data.gifts.map((g) => g.id));
            lastSliceId =
              lastSliceId !== null ? Math.max(lastSliceId, maxGiftId) : maxGiftId;
          }
          if (lastSliceId === null) {
            lastSliceId = 0;
          }
        }
      } catch (err) {
        console.error("TwitCasting Gifts poll error:", err);
      }

      if (isSubscribed) {
        timer = setTimeout(pollGifts, 3000);
      }
    };

    pollGifts();

    return () => {
      isSubscribed = false;
      if (timer) clearTimeout(timer);
    };
  }, [enabled, keys.tcToken, addGiftComment]);

  return {
    comments: unifiedComments,
    pinnedIds,
    handleBubbleClick,
  };
}
