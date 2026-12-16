"use client";

import { useEffect, useState } from "react";

type HealthStatus = "loading" | "ok" | "unconfigured" | "error";

/**
 * /api/health でSupabaseの接続状態を確認して表示する。
 * 楽天GORA APIキーの有無は検索時にしか分からないため、ここでは設定方法の案内も出す。
 */
export default function SystemStatus() {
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
      ? "bg-green-500"
      : status === "unconfigured"
        ? "bg-amber-500"
        : status === "error"
          ? "bg-red-500"
          : "bg-neutral-400";

  const text =
    status === "ok"
      ? "Supabase: 接続OK（キャッシュありで検索します）"
      : status === "unconfigured"
        ? "Supabase: 未設定（キャッシュなしで楽天GORA APIを直接呼びます）"
        : status === "error"
          ? "Supabase: 接続を確認できませんでした"
          : "接続状態を確認中…";

  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm">
      <p className="flex items-center gap-2 font-medium text-neutral-800">
        <span className={`inline-block h-2.5 w-2.5 rounded-full ${dot}`} />
        {text}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-neutral-500">
        楽天GORA APIキー（RAKUTEN_APPLICATION_ID /
        RAKUTEN_ACCESS_KEY）が未設定の場合、検索時にエラーが表示されます。
        <code className="rounded bg-neutral-100 px-1">.env.local</code>{" "}
        に設定してください。詳しくはREADMEの「画面（UI）」を参照してください。
      </p>
    </div>
  );
}
