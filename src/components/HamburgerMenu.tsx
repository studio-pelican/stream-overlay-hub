"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, Sparkles, MessageSquare, Gift, Settings2, StickyNote } from "lucide-react";

const IDLE_TIMEOUT_MS = 3000;
const IDLE_TIMEOUT_OPEN_MS = 8000;

interface MenuItem {
  href: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MENU_ITEMS: MenuItem[] = [
  {
    href: "/",
    label: "管理・設定",
    description: "配信ID・URL発行・画像設定",
    icon: Settings2,
  },
  {
    href: "/overlay/bubbles",
    label: "吹き出しオーバーレイ",
    description: "ランダム吹き出し表示",
    icon: Sparkles,
  },
  {
    href: "/overlay/list",
    label: "リストオーバーレイ",
    description: "全幅リスト表示",
    icon: MessageSquare,
  },
  {
    href: "/overlay/alert",
    label: "ギフトアラート",
    description: "スパチャ・お茶爆の通知表示",
    icon: Gift,
  },
  {
    href: "/overlay/memo",
    label: "メモオーバーレイ",
    description: "画面上の自由メモ貼り付け",
    icon: StickyNote,
  },
];

/**
 * 全画面共通の左上ハンバーガーメニュー。
 * 一定時間無操作が続くと自動的にフェードアウトし、操作を検知すると再表示されます。
 */
export function HamburgerMenu() {
  const pathname = usePathname();
  const [isVisible, setIsVisible] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoveredRef = useRef(false);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const clearHideTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    if (isHoveredRef.current) return;

    const timeout = isOpenRef.current ? IDLE_TIMEOUT_OPEN_MS : IDLE_TIMEOUT_MS;
    timerRef.current = setTimeout(() => {
      if (!isHoveredRef.current) {
        setIsVisible(false);
        setIsOpen(false);
      }
    }, timeout);
  }, [clearHideTimer]);

  const handleActivity = useCallback(() => {
    setIsVisible((prev) => (prev ? prev : true));
    scheduleHide();
  }, [scheduleHide]);

  // ページ遷移時はメニューを閉じ、タイマーを再始動する
  useEffect(() => {
    setIsOpen(false);
    setIsVisible(true);
    scheduleHide();
  }, [pathname, scheduleHide]);

  // 開閉状態が変わったらタイマー時間を切り替える
  useEffect(() => {
    if (isVisible) {
      scheduleHide();
    }
  }, [isOpen, isVisible, scheduleHide]);

  // ユーザー操作イベントの監視とEscapeキーでの閉じる処理
  useEffect(() => {
    const events: (keyof WindowEventMap)[] = [
      "mousemove",
      "mousedown",
      "touchstart",
      "scroll",
    ];

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpenRef.current) {
        setIsOpen(false);
      }
      handleActivity();
    };

    events.forEach((event) => {
      window.addEventListener(event, handleActivity, { passive: true });
    });
    window.addEventListener("keydown", onKeyDown);

    scheduleHide();

    return () => {
      clearHideTimer();
      events.forEach((event) => {
        window.removeEventListener(event, handleActivity);
      });
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [handleActivity, scheduleHide, clearHideTimer]);

  const handleMouseEnter = () => {
    isHoveredRef.current = true;
    clearHideTimer();
    setIsVisible(true);
  };

  const handleMouseLeave = () => {
    isHoveredRef.current = false;
    scheduleHide();
  };

  const normalizedPathname =
    pathname === "/" ? "/" : pathname.replace(/\/$/, "");

  return (
    <>
      {/* メニュー展開時の外側クリック検知用バックドロップ */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="menu-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 bg-transparent pointer-events-auto"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* 左上ハンバーガーメニューコンテナ */}
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="fixed top-4 left-4 z-50 pointer-events-none"
      >
        <AnimatePresence>
          {isVisible && (
            <motion.button
              key="hamburger-button"
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-label={isOpen ? "メニューを閉じる" : "メニューを開く"}
              aria-expanded={isOpen}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto flex items-center justify-center w-10 h-10 rounded-xl bg-slate-900/80 hover:bg-slate-800/95 text-slate-100 border border-white/15 backdrop-blur-md shadow-lg transition-colors cursor-pointer"
            >
              {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isVisible && isOpen && (
            <motion.nav
              key="hamburger-drawer"
              aria-label="メインメニュー"
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="pointer-events-auto mt-2 w-64 rounded-2xl bg-slate-900/90 border border-white/15 backdrop-blur-xl shadow-2xl p-2 space-y-1"
            >
              <div className="px-3 py-1.5 border-b border-white/10 mb-1">
                <p className="text-xs font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400">
                  Stream Overlay Hub
                </p>
              </div>
              {MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = normalizedPathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                      isActive
                        ? "bg-purple-600/25 border border-purple-500/40 text-white shadow-sm"
                        : "text-slate-300 hover:bg-white/10 hover:text-white border border-transparent"
                    }`}
                  >
                    <div
                      className={`p-1.5 rounded-lg ${
                        isActive
                          ? "bg-purple-500/30 text-purple-300"
                          : "bg-slate-800/80 text-slate-400"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold leading-tight">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
