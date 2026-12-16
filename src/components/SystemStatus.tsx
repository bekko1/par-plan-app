"use client";

import { useEffect, useState } from "react";

type HealthStatus = "loading" | "ok" | "unconfigured" | "error";

/**
 * /api/health でSupabaseの接続状態を確認し、小さなドットで示す。
 * バナーやアラートは出さない。緑のドットが点滅していれば接続中でアクティブ。
 * 色: 緑=接続OK、黄=未設定(キャッシュなし)、赤=接続エラー、灰=確認中。
 * showLabel を渡すとドットの横に状態の文言も出す（フッター用）。
 * 詳細はホバー時のタイトルで確認できる。
 */
export default function SystemStatus({
  showLabel = false,
}: {
  showLabel?: boolean;
}) {
  const [status, setStatus] = useState<HealthStatus>("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/health");
        const data: unknown = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok) {
          setStatus("ok");
          return;
        }
        const message =
          data && typeof data === "object" && "message" in data
            ? String((data as { message: unknown }).message)
            : "";
        setStatus(message.includes("未設定") ? "unconfigured" : "error");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dot =
    status === "ok"
      ? "bg-green-500 animate-pulse"
      : status === "unconfigured"
        ? "bg-amber-500"
        : status === "error"
          ? "bg-red-500"
          : "bg-neutral-300";

  const label =
    status === "ok"
      ? "Supabase 接続中"
      : status === "unconfigured"
        ? "Supabase 未設定（キャッシュなしで直接呼びます）"
        : status === "error"
          ? "Supabase 接続エラー"
          : "接続状態を確認中";

  return (
    <span
      title={label}
      aria-label={label}
      className="inline-flex items-center gap-1.5"
    >
      <span
        className={`inline-block h-2 w-2 shrink-0 rounded-full ${dot}`}
      />
      {showLabel && <span className="text-[11px]">{label}</span>}
    </span>
  );
}
