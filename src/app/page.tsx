"use client";

import { useState, useEffect, type ChangeEvent } from "react";
import {
  Copy,
  ExternalLink,
  Settings2,
  Youtube,
  Radio,
  CheckCircle,
  Play,
  Gift,
  ImagePlus,
  Trash2,
  Sparkles,
  MessageSquare,
  Volume2,
  StickyNote,
} from "lucide-react";
import {
  GIFT_SOUND_OPTIONS,
  playGiftSound,
  type GiftSoundPreset,
} from "@/utils/soundEffects";

const MAX_ALERT_IMAGE_SIZE = 480;

interface OverlayTarget {
  id: "bubbles" | "list" | "alert" | "memo";
  title: string;
  description: string;
  path: string;
  accentClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const OVERLAY_TARGETS: OverlayTarget[] = [
  {
    id: "bubbles",
    title: "吹き出しオーバーレイ",
    description: "ランダム位置に吹き出し表示（クリックで固定／消去）",
    path: "overlay/bubbles",
    accentClass: "text-emerald-400",
    icon: Sparkles,
  },
  {
    id: "list",
    title: "リストオーバーレイ",
    description: "画面幅いっぱいにコメント一覧を表示（大きめ文字）",
    path: "overlay/list",
    accentClass: "text-blue-400",
    icon: MessageSquare,
  },
  {
    id: "alert",
    title: "ギフトアラート",
    description: "スパチャ・お茶爆検知時に設定画像とメッセージを表示",
    path: "overlay/alert",
    accentClass: "text-yellow-300",
    icon: Gift,
  },
  {
    id: "memo",
    title: "メモオーバーレイ",
    description: "クリックでメモ作成・ドラッグ移動・×ボタンで削除",
    path: "overlay/memo",
    accentClass: "text-pink-300",
    icon: StickyNote,
  },
];

/**
 * 選択された画像ファイルを最大 320x320px に縮小し、LocalStorage 保存用の軽量 Data URL に変換します。
 */
function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("画像の読み込みに失敗しました。"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("画像データの解析に失敗しました。"));
      img.onload = () => {
        const scale = Math.min(
          1,
          MAX_ALERT_IMAGE_SIZE / Math.max(img.width, img.height)
        );
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas の初期化に失敗しました。"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/webp", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function HomePage() {
  const [ytId, setYtId] = useState("");
  const [tcId, setTcId] = useState("");
  const [tcToken, setTcToken] = useState("");
  const [giftAlertImage, setGiftAlertImage] = useState("");
  const [giftAlertMessage, setGiftAlertMessage] = useState("");
  const [giftSoundPreset, setGiftSoundPreset] =
    useState<GiftSoundPreset>("sparkle");
  const [giftSoundVolume, setGiftSoundVolume] = useState(70);
  const [isInitialized, setIsInitialized] = useState(false);
  const [imageError, setImageError] = useState("");
  const [overlayUrls, setOverlayUrls] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const ytApiKey = process.env.NEXT_PUBLIC_YOUTUBE_API_KEY || "";
  const tcClientId = process.env.NEXT_PUBLIC_TWITCASTING_CLIENT_ID || "";

  useEffect(() => {
    if (typeof window === "undefined") return;

    // TwitCastingからのリダイレクト時 (Implicit Flow: /#access_token=...)
    const hash = window.location.hash.substring(1);
    const params = new URLSearchParams(hash);
    const accessToken = params.get("access_token");

    if (accessToken) {
      localStorage.setItem("tc_access_token", accessToken);
      setTcToken(accessToken);
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    } else {
      const savedToken = localStorage.getItem("tc_access_token");
      if (savedToken) setTcToken(savedToken);
    }

    const savedYtId = localStorage.getItem("yt_video_id");
    const savedTcId = localStorage.getItem("tc_screen_id");
    const savedAlertImage = localStorage.getItem("gift_alert_image");
    const savedAlertMessage = localStorage.getItem("gift_alert_message");
    const savedSoundPreset = localStorage.getItem(
      "gift_alert_sound_preset"
    ) as GiftSoundPreset | null;
    const savedSoundVolume = localStorage.getItem("gift_alert_sound_volume");

    if (savedYtId) setYtId(savedYtId);
    if (savedTcId) setTcId(savedTcId);
    if (savedAlertImage) setGiftAlertImage(savedAlertImage);
    if (savedAlertMessage) setGiftAlertMessage(savedAlertMessage);
    if (savedSoundPreset) setGiftSoundPreset(savedSoundPreset);
    if (savedSoundVolume !== null) {
      const parsed = Number(savedSoundVolume);
      if (!Number.isNaN(parsed)) {
        setGiftSoundVolume(Math.min(100, Math.max(0, parsed)));
      }
    }
    setIsInitialized(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (isInitialized) {
      localStorage.setItem("yt_video_id", ytId);
      localStorage.setItem("tc_screen_id", tcId);
      localStorage.setItem("gift_alert_message", giftAlertMessage);
      localStorage.setItem("gift_alert_sound_preset", giftSoundPreset);
      localStorage.setItem("gift_alert_sound_volume", String(giftSoundVolume));
    }

    const baseUrl = new URL(window.location.href);
    const basePath = baseUrl.pathname.replace(/\/$/, "");
    const nextUrls: Record<string, string> = {};

    for (const target of OVERLAY_TARGETS) {
      const u = new URL(baseUrl.toString());
      u.pathname = `${basePath}/${target.path}`;
      u.search = "";
      u.hash = "";
      nextUrls[target.id] = u.toString();
    }

    setOverlayUrls(nextUrls);
  }, [
    isInitialized,
    ytId,
    tcId,
    tcToken,
    giftAlertMessage,
    giftSoundPreset,
    giftSoundVolume,
  ]);

  const handleTcLogin = () => {
    if (!tcClientId) {
      alert(
        "環境変数 NEXT_PUBLIC_TWITCASTING_CLIENT_ID が設定されていません。"
      );
      return;
    }
    const authUrl = `https://apiv2.twitcasting.tv/oauth2/authorize?client_id=${tcClientId}&response_type=token`;
    window.location.href = authUrl;
  };

  const handleAlertImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setImageError("");
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      localStorage.setItem("gift_alert_image", dataUrl);
      setGiftAlertImage(dataUrl);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "画像の保存に失敗しました。";
      setImageError(msg);
    }
  };

  const handleClearAlertImage = () => {
    localStorage.removeItem("gift_alert_image");
    setGiftAlertImage("");
    setImageError("");
  };

  const handleDummyCommentTest = () => {
    const dummyEvent = {
      id: `dummy-${Date.now()}`,
      message: "テストメッセージです！🍵",
      item_image: "https://twitcasting.tv/img/item_tea.png",
      item_name: "テストメッセージ",
      item_mp: 0,
      user_name: "テストリスナー",
      user_screen_name: "dummy_user",
      createdAt: Date.now(),
    };
    localStorage.setItem("twitcast_dummy_event", JSON.stringify(dummyEvent));
    alert(
      "ダミーのテストコメント（ギフト）を送信しました。各オーバーレイ画面（/overlay/bubbles 等）を開いていると表示されます！"
    );
  };

  const handleCopyUrl = (id: string, url: string) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex flex-col items-center justify-center pt-16 px-4 pb-6 md:pt-16 md:px-8 md:pb-8 overflow-y-auto">
      <main className="w-full max-w-4xl space-y-6 my-auto">
        {/* ヘッダー */}
        <header className="space-y-2 text-center md:text-left">
          <div className="flex items-center justify-center md:justify-start gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-blue-600 to-purple-600 rounded-2xl shadow-lg shadow-purple-500/20">
              <Settings2 className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-3xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400">
              Stream Overlay Hub
            </h1>
          </div>
          <p className="text-slate-400 text-sm">
            YouTube Live & ツイキャス コメント統合 配信オーバーレイ 管理・設定ハブ
          </p>
        </header>

        {/* 1. 環境変数の確認 */}
        <section className="bg-slate-900/60 backdrop-blur-xl p-5 rounded-2xl space-y-3 border border-slate-800 shadow-xl">
          <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-2">
            <span className="w-6 h-6 rounded-full bg-blue-600/30 text-blue-400 text-xs flex items-center justify-center font-bold">
              1
            </span>
            環境設定チェック
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="flex items-center justify-between bg-slate-950/50 p-3 rounded-xl border border-slate-800">
              <span className="text-xs text-slate-400">YouTube API Key:</span>
              {ytApiKey ? (
                <span className="text-green-400 text-xs font-semibold flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" /> 設定済み
                </span>
              ) : (
                <span className="text-red-400 text-xs">未設定</span>
              )}
            </div>
            <div className="flex items-center justify-between bg-slate-950/50 p-3 rounded-xl border border-slate-800">
              <span className="text-xs text-slate-400">
                TwitCasting Client ID:
              </span>
              {tcClientId ? (
                <span className="text-green-400 text-xs font-semibold flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" /> 設定済み
                </span>
              ) : (
                <span className="text-red-400 text-xs">未設定</span>
              )}
            </div>
          </div>
        </section>

        {/* 2. ツイキャス連携 */}
        <section className="bg-slate-900/60 backdrop-blur-xl p-5 rounded-2xl space-y-3 border border-slate-800 shadow-xl">
          <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-2">
            <span className="w-6 h-6 rounded-full bg-blue-600/30 text-blue-400 text-xs flex items-center justify-center font-bold">
              2
            </span>
            ツイキャスアカウント連携
          </h2>
          <p className="text-xs text-slate-400">
            ツイキャスのリアルタイムコメントを取得するため、配信アカウントで連携してください。
          </p>
          {tcToken ? (
            <div className="flex items-center justify-between bg-slate-950/50 p-3.5 rounded-xl border border-emerald-900/40">
              <span className="text-emerald-400 font-medium text-xs md:text-sm flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400" />{" "}
                ツイキャス連携完了 (アクセストークン保持中)
              </span>
              <button
                onClick={() => {
                  localStorage.removeItem("tc_access_token");
                  setTcToken("");
                }}
                className="text-xs text-red-400 hover:text-red-300 underline transition-colors"
              >
                連携解除
              </button>
            </div>
          ) : (
            <button
              onClick={handleTcLogin}
              className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold py-2.5 px-5 text-sm rounded-xl transition-all shadow-lg shadow-blue-600/20 active:scale-[0.99] flex items-center gap-2"
            >
              <Radio className="w-4 h-4" /> ツイキャスでログインして連携
            </button>
          )}
        </section>

        {/* 3. 配信情報の入力 */}
        <section className="bg-slate-900/60 backdrop-blur-xl p-5 rounded-2xl space-y-4 border border-slate-800 shadow-xl">
          <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-2">
            <span className="w-6 h-6 rounded-full bg-blue-600/30 text-blue-400 text-xs flex items-center justify-center font-bold">
              3
            </span>
            配信IDの設定
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Youtube className="w-4 h-4 text-red-500" /> YouTube ユーザーID
                / Video ID
              </label>
              <input
                type="text"
                className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none transition-all font-mono"
                placeholder="例: @handle / UC... / dQw4w9WgXcQ"
                value={ytId}
                onChange={(e) => setYtId(e.target.value)}
              />
              <p className="text-[11px] text-slate-400 leading-snug">
                @ハンドル名、チャンネルID (UC...)、動画ID、またはYouTube
                URLに対応（配信開始前は30秒ごとに自動チェック）
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-blue-400" /> ツイキャス Screen
                ID
              </label>
              <input
                type="text"
                className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none transition-all font-mono"
                placeholder="例: c:pelican_mizudori"
                value={tcId}
                onChange={(e) => setTcId(e.target.value)}
              />
            </div>
          </div>
        </section>

        {/* 4. ギフトアラート設定（スパチャ・お茶爆通知用） */}
        <section className="bg-slate-900/60 backdrop-blur-xl p-5 rounded-2xl space-y-4 border border-slate-800 shadow-xl">
          <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-2">
            <span className="w-6 h-6 rounded-full bg-blue-600/30 text-blue-400 text-xs flex items-center justify-center font-bold">
              4
            </span>
            ギフトアラート設定（スパチャ・お茶爆等）
          </h2>
          <p className="text-xs text-slate-400">
            YouTube のスーパーチャットやツイキャスのギフトを検知した際、ギフトアラート画面（
            <code className="text-purple-300">/overlay/alert</code>
            ）に表示する画像とメッセージを設定します。
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-yellow-400" />{" "}
                アラート表示画像（自動で縮小・圧縮保存）
              </label>
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl bg-slate-950/80 border border-slate-700/80 flex items-center justify-center overflow-hidden flex-shrink-0">
                  {giftAlertImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={giftAlertImage}
                      alt="設定画像プレビュー"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <Gift className="w-6 h-6 text-slate-600" />
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium py-2 px-3 rounded-lg transition-colors inline-flex items-center gap-1.5">
                    <ImagePlus className="w-3.5 h-3.5 text-purple-400" />
                    画像を選択
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAlertImageChange}
                      className="hidden"
                    />
                  </label>
                  {giftAlertImage && (
                    <button
                      type="button"
                      onClick={handleClearAlertImage}
                      className="bg-slate-900 hover:bg-red-950/60 border border-slate-700 hover:border-red-500/50 text-red-400 text-xs font-medium py-2 px-3 rounded-lg transition-colors inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> クリア
                    </button>
                  )}
                </div>
              </div>
              {imageError && (
                <p className="text-xs text-red-400">{imageError}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                アラート時の添えメッセージ
              </label>
              <input
                type="text"
                className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                placeholder="例: 応援ありがとうございます！🎉"
                value={giftAlertMessage}
                onChange={(e) => setGiftAlertMessage(e.target.value)}
              />
              <p className="text-[11px] text-slate-400">
                未入力の場合は「応援ありがとうございます！🎉」が表示されます。
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-purple-400" />{" "}
                効果音（Web Audio API）
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={giftSoundPreset}
                  onChange={(e) =>
                    setGiftSoundPreset(e.target.value as GiftSoundPreset)
                  }
                  className="flex-1 bg-slate-950/70 border border-slate-700/80 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                >
                  {GIFT_SOUND_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}（{opt.description}）
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    void playGiftSound(giftSoundPreset, giftSoundVolume / 100)
                  }
                  disabled={giftSoundPreset === "none" || giftSoundVolume === 0}
                  className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-slate-200 rounded-xl transition-colors flex items-center gap-1.5 text-xs font-medium flex-shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  試聴
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300 flex items-center justify-between">
                <span>効果音の音量</span>
                <span className="font-mono text-purple-300">
                  {giftSoundVolume}%
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={giftSoundVolume}
                onChange={(e) => setGiftSoundVolume(Number(e.target.value))}
                disabled={giftSoundPreset === "none"}
                className="w-full accent-purple-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed mt-2"
              />
              <p className="text-[11px] text-slate-400">
                OBS のブラウザソースでは「OBS 経由で音声を制御」を有効にすると配信音量も調整できます。
              </p>
            </div>
          </div>
        </section>

        {/* 5. OBS用オーバーレイURL & サンプルプレビュー */}
        <section className="bg-slate-900/60 backdrop-blur-xl p-5 rounded-2xl space-y-4 border border-slate-800 shadow-xl">
          <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-2">
            <span className="w-6 h-6 rounded-full bg-blue-600/30 text-blue-400 text-xs flex items-center justify-center font-bold">
              5
            </span>
            オーバーレイ URL & サンプルプレビュー
          </h2>

          <div className="space-y-3">
            {OVERLAY_TARGETS.map((target) => {
              const Icon = target.icon;
              const url = overlayUrls[target.id] || `/${target.path}`;
              const demoUrl = `${url}?demo=true`;

              return (
                <div
                  key={target.id}
                  className="bg-slate-950/50 border border-slate-800/90 rounded-xl p-3.5 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <div className="flex items-center gap-2">
                      <Icon className={`w-4 h-4 ${target.accentClass}`} />
                      <span className="text-sm font-semibold text-slate-100">
                        {target.title}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {target.description}
                    </span>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={url}
                      className={`flex-1 min-w-0 bg-slate-950 ${target.accentClass} font-mono text-xs border border-slate-800 rounded-lg px-3 py-2 outline-none`}
                    />
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(target.id, url)}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors flex items-center gap-1.5 text-xs flex-shrink-0 cursor-pointer"
                      title="URLをコピー"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedId === target.id ? "コピー済" : "コピー"}
                    </button>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg transition-colors inline-flex items-center gap-1.5 text-xs font-medium flex-shrink-0"
                      title="本番画面を別タブで開く"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      開く
                    </a>
                    <a
                      href={demoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 bg-emerald-600/80 hover:bg-emerald-500 text-white rounded-lg transition-colors inline-flex items-center gap-1.5 text-xs font-medium flex-shrink-0"
                      title="ダミーデータで動作プレビュー"
                    >
                      <Play className="w-3.5 h-3.5" />
                      サンプル
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleDummyCommentTest}
              className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-all text-xs md:text-sm cursor-pointer"
            >
              <Play className="w-4 h-4 text-pink-400" />{" "}
              開いているオーバーレイへテスト通知を送信（LocalStorage同期）
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400 bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
            <strong>OBS設定手順:</strong>
            <br />
            1. OBSで「ブラウザ」ソースを追加
            <br />
            2.
            用途に合わせたオーバーレイURLを貼り付け（設定内容はブラウザのLocalStorageを通じて自動同期されます）
            <br />
            3. 推奨サイズを設定（画面全体：
            <code className="text-purple-300">1920 × 1080</code> ／
            一部エリア配置の最小目安：横長{" "}
            <code className="text-purple-300">640 × 360</code> 以上、縦長{" "}
            <code className="text-purple-300">320〜360 × 400</code> 以上）
            <br />
            4. カスタムCSSの透明化設定 (
            <code>body &#123; background-color: rgba(0, 0, 0, 0); &#125;</code>)
            はそのままご利用いただけます。
          </p>
        </section>
      </main>
    </div>
  );
}
