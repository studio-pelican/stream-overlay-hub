export type GiftSoundPreset = "sparkle" | "chime" | "fanfare" | "coin" | "none";

export interface GiftSoundOption {
  id: GiftSoundPreset;
  label: string;
  description: string;
}

export const GIFT_SOUND_OPTIONS: GiftSoundOption[] = [
  {
    id: "sparkle",
    label: "キラキラ",
    description: "明るい上昇アルペジオ",
  },
  {
    id: "chime",
    label: "チャイム",
    description: "澄んだ2音の通知音",
  },
  {
    id: "fanfare",
    label: "ファンファーレ",
    description: "ゲーム風の祝福サウンド",
  },
  {
    id: "coin",
    label: "コイン",
    description: "軽快なレトロ風サウンド",
  },
  {
    id: "none",
    label: "なし（ミュート）",
    description: "効果音を鳴らさない",
  },
];

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * ユーザー操作（クリック・タップ等）の同期イベント内で呼び出し、AudioContext を有効化します。
 */
export async function unlockAudioContext(): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      await Promise.race([
        ctx.resume(),
        new Promise<void>((resolve) => setTimeout(resolve, 150)),
      ]);
    }
    return ctx.state === "running";
  } catch {
    return false;
  }
}

export function isAudioUnlocked(): boolean {
  const ctx = getAudioContext();
  return ctx?.state === "running";
}

interface NoteSpec {
  freq: number;
  start: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
}

function scheduleNotes(
  ctx: AudioContext,
  masterGain: GainNode,
  notes: NoteSpec[]
) {
  const now = ctx.currentTime;

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const noteGain = ctx.createGain();

    osc.type = note.type ?? "sine";
    osc.frequency.setValueAtTime(note.freq, now + note.start);

    const peak = Math.max(0.001, note.gain ?? 0.35);
    const t0 = now + note.start;
    const tAttack = t0 + 0.015;
    const tEnd = t0 + note.duration;

    // クリックノイズを防ぐため滑らかに立ち上げ・減衰させる
    noteGain.gain.setValueAtTime(0.0001, t0);
    noteGain.gain.linearRampToValueAtTime(peak, tAttack);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    osc.connect(noteGain);
    noteGain.connect(masterGain);

    osc.start(t0);
    osc.stop(tEnd + 0.02);
  }
}

/**
 * Web Audio API を使用して指定されたプリセットのギフト効果音を再生します。
 * @param preset 効果音プリセット
 * @param volume 音量（0.0 〜 1.0）
 * @returns 再生がスケジュールされた場合 true、自動再生制限等でブロックされた場合 false
 */
export async function playGiftSound(
  preset: GiftSoundPreset,
  volume = 0.7
): Promise<boolean> {
  if (preset === "none" || volume <= 0) return false;

  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === "suspended") {
      await Promise.race([
        ctx.resume(),
        new Promise<void>((resolve) => setTimeout(resolve, 150)),
      ]);
    }

    if (ctx.state !== "running") {
      return false;
    }

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(
      Math.min(1, Math.max(0, volume)),
      ctx.currentTime
    );
    masterGain.connect(ctx.destination);

    switch (preset) {
      case "sparkle":
        // C5 - E5 - G5 - C6 - E6 のキラキラ上昇アルペジオ
        scheduleNotes(ctx, masterGain, [
          { freq: 523.25, start: 0.0, duration: 0.28, type: "triangle", gain: 0.3 },
          { freq: 659.25, start: 0.06, duration: 0.3, type: "triangle", gain: 0.3 },
          { freq: 783.99, start: 0.12, duration: 0.32, type: "triangle", gain: 0.32 },
          { freq: 1046.5, start: 0.18, duration: 0.42, type: "sine", gain: 0.36 },
          { freq: 1318.51, start: 0.25, duration: 0.5, type: "sine", gain: 0.28 },
        ]);
        break;

      case "chime":
        // 澄んだ2音チャイム（E5 → A5 + 倍音）
        scheduleNotes(ctx, masterGain, [
          { freq: 659.25, start: 0.0, duration: 0.35, type: "sine", gain: 0.35 },
          { freq: 1318.5, start: 0.0, duration: 0.25, type: "sine", gain: 0.1 },
          { freq: 880.0, start: 0.14, duration: 0.55, type: "sine", gain: 0.38 },
          { freq: 1760.0, start: 0.14, duration: 0.4, type: "sine", gain: 0.12 },
        ]);
        break;

      case "fanfare":
        // 短い祝福ファンファーレ（C5 - E5 - G5 - C6）
        scheduleNotes(ctx, masterGain, [
          { freq: 523.25, start: 0.0, duration: 0.14, type: "triangle", gain: 0.32 },
          { freq: 659.25, start: 0.1, duration: 0.14, type: "triangle", gain: 0.32 },
          { freq: 783.99, start: 0.2, duration: 0.14, type: "triangle", gain: 0.34 },
          { freq: 1046.5, start: 0.3, duration: 0.55, type: "triangle", gain: 0.38 },
          { freq: 523.25, start: 0.3, duration: 0.55, type: "sine", gain: 0.22 },
          { freq: 783.99, start: 0.3, duration: 0.55, type: "sine", gain: 0.22 },
        ]);
        break;

      case "coin":
        // レトロゲーム風の軽快な2音（B5 → E6）
        scheduleNotes(ctx, masterGain, [
          { freq: 987.77, start: 0.0, duration: 0.1, type: "square", gain: 0.16 },
          { freq: 1318.51, start: 0.08, duration: 0.32, type: "square", gain: 0.18 },
        ]);
        break;
    }

    return true;
  } catch {
    return false;
  }
}
