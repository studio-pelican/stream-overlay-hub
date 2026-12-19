import { useState, useEffect, useRef } from "react";
import type { NormalizedComment } from "@/types/comment";

const RETRY_INTERVAL_MS = 30000;

type ParsedYouTubeTarget =
  | { type: "video"; id: string }
  | { type: "channel"; id: string }
  | { type: "handle"; handle: string };

/**
 * 入力された文字列（YouTube URL / @ハンドル / チャンネルID / Video ID）を判別します。
 */
function parseYouTubeTarget(raw: string): ParsedYouTubeTarget | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // URL としてパースを試みる
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (url.hostname.includes("youtu.be")) {
        const videoId = url.pathname.replace(/^\//, "").split("/")[0];
        if (videoId) return { type: "video", id: videoId };
      }

      const vParam = url.searchParams.get("v");
      if (vParam) return { type: "video", id: vParam };

      const liveMatch = url.pathname.match(/^\/live\/([^/]+)/);
      if (liveMatch?.[1]) return { type: "video", id: liveMatch[1] };

      const channelMatch = url.pathname.match(/^\/channel\/(UC[a-zA-Z0-9_-]{22})/);
      if (channelMatch?.[1]) return { type: "channel", id: channelMatch[1] };

      const handleMatch = url.pathname.match(/^\/(@[^/]+)/);
      if (handleMatch?.[1]) return { type: "handle", handle: handleMatch[1] };
    } catch {
      // URL パース失敗時は通常の文字列判別へフォールバック
    }
  }

  if (trimmed.startsWith("@")) {
    return { type: "handle", handle: trimmed };
  }

  if (/^UC[a-zA-Z0-9_-]{22}$/.test(trimmed)) {
    return { type: "channel", id: trimmed };
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { type: "video", id: trimmed };
  }

  return { type: "handle", handle: `@${trimmed}` };
}

interface LiveVideoItem {
  id: string;
  liveStreamingDetails?: {
    activeLiveChatId?: string;
    actualStartTime?: string;
    actualEndTime?: string;
  };
}

/**
 * YouTube Live のコメントを取得するカスタムフック。
 * Video ID のほか、@ハンドルやチャンネル ID からも省クォータ方式でライブ中の配信を自動特定します。
 * 配信開始前の場合は 30 秒ごとに再チェックを行います。
 */
export function useYouTubeChat(targetInput: string | null, apiKey: string | null) {
  const [comments, setComments] = useState<NormalizedComment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const liveChatIdRef = useRef<string | null>(null);
  const nextPageTokenRef = useRef<string | null>(null);
  const uploadsPlaylistIdRef = useRef<string | null>(null);
  const isPollingRef = useRef(false);

  useEffect(() => {
    liveChatIdRef.current = null;
    nextPageTokenRef.current = null;
    uploadsPlaylistIdRef.current = null;
    isPollingRef.current = false;

    const target = targetInput ? parseYouTubeTarget(targetInput) : null;
    if (!target || !apiKey) {
      setIsConnected(false);
      setError(null);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    let mounted = true;

    const scheduleRetry = () => {
      if (!mounted) return;
      timer = setTimeout(fetchChatId, RETRY_INTERVAL_MS);
    };

    const resolveUploadsPlaylistId = async (): Promise<string | null> => {
      if (uploadsPlaylistIdRef.current) {
        return uploadsPlaylistIdRef.current;
      }

      const url = new URL("https://www.googleapis.com/youtube/v3/channels");
      url.searchParams.set("part", "contentDetails");
      url.searchParams.set("key", apiKey);

      if (target.type === "handle") {
        url.searchParams.set("forHandle", target.handle);
      } else if (target.type === "channel") {
        url.searchParams.set("id", target.id);
      } else {
        return null;
      }

      const res = await fetch(url.toString());
      const data = await res.json();

      if (data.error) {
        throw new Error(data.error.message || "Channel lookup failed");
      }

      const uploadsId =
        data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads ?? null;
      if (uploadsId) {
        uploadsPlaylistIdRef.current = uploadsId;
      }
      return uploadsId;
    };

    const findActiveLiveChatFromPlaylist = async (
      playlistId: string
    ): Promise<string | null> => {
      const playlistUrl = new URL(
        "https://www.googleapis.com/youtube/v3/playlistItems"
      );
      playlistUrl.searchParams.set("part", "contentDetails");
      playlistUrl.searchParams.set("playlistId", playlistId);
      playlistUrl.searchParams.set("maxResults", "10");
      playlistUrl.searchParams.set("key", apiKey);

      const playlistRes = await fetch(playlistUrl.toString());
      const playlistData = await playlistRes.json();

      if (playlistData.error) {
        throw new Error(playlistData.error.message || "Playlist lookup failed");
      }

      const videoIds: string[] = (playlistData.items ?? [])
        .map((item: { contentDetails?: { videoId?: string } }) => item.contentDetails?.videoId)
        .filter((id: string | undefined): id is string => Boolean(id));

      if (videoIds.length === 0) return null;

      const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
      videosUrl.searchParams.set("part", "liveStreamingDetails");
      videosUrl.searchParams.set("id", videoIds.join(","));
      videosUrl.searchParams.set("key", apiKey);

      const videosRes = await fetch(videosUrl.toString());
      const videosData = await videosRes.json();

      if (videosData.error) {
        throw new Error(videosData.error.message || "Videos lookup failed");
      }

      const items: LiveVideoItem[] = videosData.items ?? [];
      // 開始済みかつ未終了で activeLiveChatId を持つ配信を優先
      const activeStream =
        items.find(
          (item) =>
            item.liveStreamingDetails?.activeLiveChatId &&
            item.liveStreamingDetails?.actualStartTime &&
            !item.liveStreamingDetails?.actualEndTime
        ) ??
        items.find((item) => item.liveStreamingDetails?.activeLiveChatId);

      return activeStream?.liveStreamingDetails?.activeLiveChatId ?? null;
    };

    const fetchChatId = async () => {
      if (!mounted) return;
      try {
        let activeChatId: string | null = null;

        if (target.type === "video") {
          const res = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(target.id)}&key=${apiKey}`
          );
          const data = await res.json();
          if (data.error) {
            throw new Error(data.error.message || "Video lookup failed");
          }
          activeChatId =
            data.items?.[0]?.liveStreamingDetails?.activeLiveChatId ?? null;
        } else {
          const uploadsId = await resolveUploadsPlaylistId();
          if (!uploadsId) {
            setIsConnected(false);
            setError("YouTube: Channel not found.");
            scheduleRetry();
            return;
          }
          activeChatId = await findActiveLiveChatFromPlaylist(uploadsId);
        }

        if (!mounted) return;

        if (activeChatId) {
          liveChatIdRef.current = activeChatId;
          setIsConnected(true);
          setError(null);
          pollMessages();
        } else {
          setIsConnected(false);
          setError("YouTube: Waiting for active live stream (retrying every 30s).");
          scheduleRetry();
        }
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : String(err);
        setIsConnected(false);
        setError(`YouTube Error: ${message}`);
        scheduleRetry();
      }
    };

    const pollMessages = async () => {
      if (!mounted) return;
      if (isPollingRef.current) return;
      isPollingRef.current = true;
      try {
        const url = new URL(
          "https://www.googleapis.com/youtube/v3/liveChat/messages"
        );
        url.searchParams.set("liveChatId", liveChatIdRef.current!);
        url.searchParams.set("part", "snippet,authorDetails");
        url.searchParams.set("key", apiKey);
        if (nextPageTokenRef.current) {
          url.searchParams.set("pageToken", nextPageTokenRef.current);
        }

        const res = await fetch(url.toString());
        const data = await res.json();

        if (!mounted) return;

        if (data.error) {
          setError(`YouTube API Error: ${data.error.message}`);
          setIsConnected(false);
        } else {
          setError(null);
          setIsConnected(true);
          // 最初のフェッチ時は履歴をスキップし、nextPageTokenのみ保持する
          if (data.items && nextPageTokenRef.current) {
            const newComments: NormalizedComment[] = data.items.map(
              (item: {
                id: string;
                authorDetails: {
                  displayName: string;
                  profileImageUrl: string;
                };
                snippet: {
                  type?: string;
                  textMessageDetails?: { messageText?: string };
                  superChatDetails?: {
                    amountDisplayString?: string;
                    userComment?: string;
                  };
                  superStickerDetails?: {
                    amountDisplayString?: string;
                    superStickerMetadata?: { altText?: string };
                  };
                  displayMessage?: string;
                  publishedAt: string;
                };
              }) => {
                const snippetType = item.snippet.type;
                if (snippetType === "superChatEvent" && item.snippet.superChatDetails) {
                  const amount = item.snippet.superChatDetails.amountDisplayString || "";
                  const userComment = item.snippet.superChatDetails.userComment || "";
                  return {
                    id: item.id,
                    platform: "youtube" as const,
                    authorName: item.authorDetails.displayName,
                    authorIcon: item.authorDetails.profileImageUrl,
                    message: userComment
                      ? `Super Chat (${amount}): ${userComment}`
                      : `Super Chat (${amount}) を贈りました！`,
                    timestamp: new Date(item.snippet.publishedAt).getTime(),
                    isGift: true,
                    giftInfo: {
                      itemName: `Super Chat ${amount}`.trim(),
                      itemMp: 0,
                      itemImage: "",
                    },
                  };
                }

                if (snippetType === "superStickerEvent" && item.snippet.superStickerDetails) {
                  const amount = item.snippet.superStickerDetails.amountDisplayString || "";
                  const altText = item.snippet.superStickerDetails.superStickerMetadata?.altText || "Super Sticker";
                  return {
                    id: item.id,
                    platform: "youtube" as const,
                    authorName: item.authorDetails.displayName,
                    authorIcon: item.authorDetails.profileImageUrl,
                    message: `Super Sticker (${amount}): ${altText}`,
                    timestamp: new Date(item.snippet.publishedAt).getTime(),
                    isGift: true,
                    giftInfo: {
                      itemName: `Super Sticker ${amount}`.trim(),
                      itemMp: 0,
                      itemImage: "",
                    },
                  };
                }

                return {
                  id: item.id,
                  platform: "youtube" as const,
                  authorName: item.authorDetails.displayName,
                  authorIcon: item.authorDetails.profileImageUrl,
                  message:
                    item.snippet.textMessageDetails?.messageText ||
                    item.snippet.displayMessage ||
                    "",
                  timestamp: new Date(item.snippet.publishedAt).getTime(),
                };
              }
            );

            if (newComments.length > 0) {
              setComments((prev) => {
                const merged = [...prev, ...newComments];
                return merged.slice(-50); // 最新の50件のみ保持
              });
            }
          }
          nextPageTokenRef.current = data.nextPageToken;

          const pollingIntervalMillis = data.pollingIntervalMillis || 3000;
          timer = setTimeout(() => {
            isPollingRef.current = false;
            pollMessages();
          }, pollingIntervalMillis);
          return;
        }
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : String(err);
        setError(`YouTube Poll Error: ${message}`);
        setIsConnected(false);
      }
      isPollingRef.current = false;
      if (mounted) {
        timer = setTimeout(pollMessages, 10000);
      }
    };

    fetchChatId();

    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
    };
  }, [targetInput, apiKey]);

  return {
    comments,
    error,
    isConnected,
    clearComments: () => setComments([]),
  };
}
