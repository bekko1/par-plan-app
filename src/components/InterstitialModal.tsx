"use client";

import { useEffect, useState } from "react";
import { formatYen, stockStatusLabel } from "@/lib/ui/presets";
import type { CourseSummary, NormalizedPlan } from "@/lib/ui/types";

export interface InterstitialTarget {
  mode: "plan" | "calendar";
  course: CourseSummary;
  /** mode === "plan" のとき対象プラン */
  plan?: NormalizedPlan;
  playDate?: string;
  /** 遷移先URLのフォールバック(取得済みの素のURLまたはアフィリエイトURL) */
  fallbackUrl: string | null;
}

interface InterstitialModalProps {
  target: InterstitialTarget | null;
  onClose: () => void;
}

/**
 * 楽天GORAへの遷移前に表示する確認インタースティシャル。
 * 旅行業法の対象外(情報サービス)とするためのUI要件:
 * - 表示価格は「参考価格」として示し、免責を表示する
 * - 遷移前に確認画面を挟む
 * - 予約・契約が当サイトで完了するような文言を使わない
 *   (予約・契約は楽天GORAで行われる)
 *
 * 遷移先URLは表示直前に /api/affiliate/* で取得し直す
 * (アフィリエイトURLはキャッシュしない方針)。
 * 取得に失敗した場合はフォールバックURLを使う。
 * 遷移は通常のアンカーによる別タブ遷移のため、Cookieベースの
 * アフィリエイト計測は壊れない。
 */
export default function InterstitialModal({
  target,
  onClose,
}: InterstitialModalProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchFailed, setFetchFailed] = useState(false);

  useEffect(() => {
    if (!target) return;
    setUrl(null);
    setFetchFailed(false);
    let cancelled = false;
    const fetchUrl = async () => {
      setLoading(true);
      try {
        const endpoint =
          target.mode === "plan"
            ? `/api/affiliate/plan?${new URLSearchParams({
                courseId: String(target.course.id),
                playDate: target.playDate ?? "",
                planId: target.plan?.key ?? "",
              }).toString()}`
            : `/api/affiliate/course?${new URLSearchParams({
                courseId: String(target.course.id),
              }).toString()}`;
        const res = await fetch(endpoint);
        const data: unknown = await res.json().catch(() => null);
        if (cancelled) return;
        const freshUrl =
          data && typeof data === "object"
            ? target.mode === "plan"
              ? ((data as { urlPc?: unknown }).urlPc ?? null)
              : ((data as { reserveCalUrl?: unknown }).reserveCalUrl ?? null)
            : null;
        if (typeof freshUrl === "string" && freshUrl.length > 0) {
          setUrl(freshUrl);
        } else {
          setFetchFailed(true);
          setUrl(target.fallbackUrl);
        }
      } catch {
        if (cancelled) return;
        setFetchFailed(true);
        setUrl(target.fallbackUrl);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void fetchUrl();
    return () => {
      cancelled = true;
    };
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const plan = target.plan;
  const isRequestOnly = plan?.stock?.status === 5;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="楽天GORAへ進む前の確認"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-bold text-neutral-900">
          楽天GORAの予約ページへ進む前にご確認ください
        </h2>

        <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-800">
          <p className="font-bold">{target.course.name}</p>
          {target.playDate && (
            <p className="mt-1 text-xs text-neutral-500">
              プレー日 {target.playDate}
            </p>
          )}
          {plan && (
            <>
              <p className="mt-2">{plan.name}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-500">
                {plan.lunch && <span>昼食付</span>}
                {plan.caddie === true && <span>キャディ付</span>}
                {plan.caddie === false && <span>セルフ</span>}
                {plan.playerMin != null && plan.playerMax != null && (
                  <span>
                    {plan.playerMin}〜{plan.playerMax}名
                  </span>
                )}
                {plan.stock && (
                  <span>{stockStatusLabel(plan.stock.status)}</span>
                )}
              </p>
              <p className="mt-2">
                <span className="text-xs text-neutral-500">
                  参考価格（プラン料金）{" "}
                </span>
                <span className="text-base font-bold text-green-700">
                  {plan.price != null ? formatYen(plan.price) : "料金不明"}
                </span>
              </p>
            </>
          )}
          {target.mode === "calendar" && (
            <p className="mt-2 text-xs text-neutral-600">
              このコースの予約カレンダーを楽天GORAで開きます。
            </p>
          )}
        </div>

        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs leading-relaxed text-neutral-600">
          <li>
            表示価格は参考価格です。最新の料金・在庫は楽天GORAの予約ページでご確認ください。
          </li>
          <li>
            パープランはゴルフ場・プランの情報を提供する情報サービスです。予約・契約は楽天GORAで行われます。パープランでは予約を受け付けていません。
          </li>
          <li>
            進むと楽天GORAのサイトに移動します。パープランは旅行業者ではありません。
          </li>
          {isRequestOnly && (
            <li>
              このプランはリクエスト予約です。予約の確定にはゴルフ場の確認が必要です。
            </li>
          )}
        </ul>

        {fetchFailed && url && (
          <p className="mt-3 rounded bg-amber-50 p-2 text-xs text-amber-800">
            最新の予約リンクを取得できなかったため、表示中のリンクで進みます。料金・在庫は予約ページでご確認ください。
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="rounded-lg border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
          >
            戻る
          </button>
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-green-700 px-4 py-2.5 text-center text-sm font-bold text-white hover:bg-green-800"
            >
              {target.mode === "plan"
                ? "楽天GORAの予約ページへ進む"
                : "楽天GORAの予約カレンダーを開く"}
            </a>
          ) : (
            <span className="rounded-lg bg-neutral-300 px-4 py-2.5 text-center text-sm font-bold text-white">
              {loading ? "予約リンクを取得中…" : "予約リンクなし"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
