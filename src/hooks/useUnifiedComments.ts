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
    (gift: Gift) => {
      const giftComment: NormalizedComment = {
        id: `gift-${gift.id}`,
        platform: "twitcasting",
        authorName: gift.user_name,
        authorIcon: "https://twitcasting.tv/img/item_tea.png",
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

  // ツイキャスWebSocket（リアルタイムギフト＆コメント取得）
  useEffect(() => {
    if (!enabled || !tcId || !keys.tcToken) return;

    let ws: WebSocket | null = null;
    let isSubscribed = true;

    const connectWebSocket = async () => {
      try {
        const res = new URL(
          `https://apiv2.twitcasting.tv/users/${tcId}/current_live`
        );
        const liveRes = await fetch(res.toString(), {
          headers: {
            Accept: "application/json",
            "X-Api-Version": "2.0",
            Authorization: `Bearer ${keys.tcToken}`,
          },
        });

        if (!liveRes.ok) return;
        const liveData = await liveRes.json();
        const movieId = liveData.movie?.id;
        if (!movieId) return;

        // WebSocketのURLを取得
        const wsRes = await fetch(
          `https://apiv2.twitcasting.tv/movies/${movieId}/events/sub`,
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "X-Api-Version": "2.0",
              Authorization: `Bearer ${keys.tcToken}`,
            },
          }
        );

        if (!wsRes.ok) return;
        const wsData = await wsRes.json();
        const wsUrl = wsData.url;

        if (!isSubscribed || !wsUrl) return;

        ws = new WebSocket(wsUrl);

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);

            // アイテム（ギフト）送信イベントの検知
            if (data.type === "item" || data.type === "item_send") {
              const item = data.item;
              const sender = data.sender;

              if (item) {
                const newGift: Gift = {
                  id: `tc-gift-${data.id || Date.now()}-${Math.random()}`,
                  message: item.message || "",
                  item_image:
                    item.image || "https://twitcasting.tv/img/item_tea.png",
                  item_name: item.name || "アイテム",
                  item_mp: item.mp || 0,
                  user_name: sender?.name || "リスナー",
                  user_screen_name: sender?.screen_id || "",
                  createdAt: Date.now(),
                };
                addGiftComment(newGift);
              }
            }
          } catch (e) {
            console.error("WS Parse Error:", e);
          }
        };

        ws.onerror = (e) => console.error("WS Error:", e);
        ws.onclose = () => {
          if (isSubscribed) {
            setTimeout(connectWebSocket, 5000);
          }
        };
      } catch (err) {
        console.error("TwitCasting WS connect error:", err);
      }
    };

    connectWebSocket();

    return () => {
      isSubscribed = false;
      if (ws) ws.close();
    };
  }, [enabled, tcId, keys.tcToken, addGiftComment]);

  return {
    comments: unifiedComments,
    pinnedIds,
    handleBubbleClick,
  };
}
