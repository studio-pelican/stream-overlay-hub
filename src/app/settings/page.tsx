"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * 旧設定画面 (/settings) へのアクセスおよび TwitCasting OAuth コールバック互換用リダイレクト。
 * URL ハッシュ（#access_token=...）を保持したままトップの管理・設定画面 (/) へ遷移します。
 */
export default function LegacySettingsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    router.replace(`/${hash}`);
  }, [router]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
      管理・設定画面へ移動しています...
    </div>
  );
}
