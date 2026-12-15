"use client";

import { useMemo } from "react";
import {
  formatYen,
  planTypeLabel,
  stockStatusLabel,
} from "@/lib/ui/presets";
import { comparePlansByPrice, minPlanPrice } from "@/lib/ui/normalize";
import type { CoursePlans, CourseSummary, NormalizedPlan } from "@/lib/ui/types";

interface PlanComparisonProps {
  courses: CourseSummary[];
  plansByCourse: Map<number, CoursePlans>;
  playDate: string;
  loading: boolean;
  error: string | null;
}

const MAX_PLANS_SHOWN = 5;

function StockBadge({ status }: { status: number | null }) {
  const tone =
    status === 5
      ? "bg-amber-100 text-amber-800"
      : status === 6 || status == null
        ? "bg-neutral-200 text-neutral-600"
        : "bg-green-100 text-green-800";
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}
    >
      {stockStatusLabel(status)}
    </span>
  );
}

function PlanRow({
  plan,
  reserveUrlFallback,
}: {
  plan: NormalizedPlan;
  reserveUrlFallback: string | null;
}) {
  const reserveUrl = plan.stock?.reserveUrlPc ?? reserveUrlFallback;
  const typeLabel = planTypeLabel(plan.planType);
  return (
    <li className="border-t border-neutral-100 py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium leading-snug text-neutral-900">
            {plan.name}
            {typeLabel && (
              <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700">
                {typeLabel}
              </span>
            )}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-500">
            {plan.lunch && <span>昼食付</span>}
            {plan.caddie === true && <span>キャディ付</span>}
            {plan.caddie === false && <span>セルフ</span>}
            {plan.playerMin != null && plan.playerMax != null && (
              <span>
                {plan.playerMin}〜{plan.playerMax}名
              </span>
            )}
            {plan.startTimeZone && <span>開始 {plan.startTimeZone}</span>}
            {plan.round != null && <span>{plan.round}ラウンド</span>}
          </p>
          <p className="mt-1.5">
            <StockBadge status={plan.stock?.status ?? null} />
          </p>
        </div>
        <div className="shrink-0 text-right">
          {plan.price != null ? (
            <p className="text-base font-bold text-neutral-900">
              {formatYen(plan.price)}
            </p>
          ) : (
            <p className="text-sm text-neutral-400">料金不明</p>
          )}
          {reserveUrl ? (
            <a
              href={reserveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block rounded-lg bg-green-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-800"
            >
              予約する
            </a>
          ) : (
            <p className="mt-1 text-[11px] text-neutral-400">
              予約リンクなし
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * 選択したコースのプラン比較。最安価格が安い順に並べ、最安コースにバッジを付ける。
 * プランは料金順に最大5件まで表示する。
 */
export default function PlanComparison({
  courses,
  plansByCourse,
  playDate,
  loading,
  error,
}: PlanComparisonProps) {
  const sorted = useMemo(() => {
    const withPrice = courses.map((course) => {
      const coursePlans = plansByCourse.get(course.id);
      return {
        course,
        coursePlans,
        minPrice: coursePlans ? minPlanPrice(coursePlans.plans) : null,
      };
    });
    withPrice.sort((a, b) => {
      if (a.minPrice == null && b.minPrice == null) return 0;
      if (a.minPrice == null) return 1;
      if (b.minPrice == null) return -1;
      return a.minPrice - b.minPrice;
    });
    return withPrice;
  }, [courses, plansByCourse]);

  const cheapestId = sorted[0]?.minPrice != null ? sorted[0]?.course.id : null;

  return (
    <section aria-label="プラン比較" className="mt-8">
      <h2 className="text-base font-bold text-neutral-800">
        プラン比較（{playDate}）
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-neutral-500">
        表示価格は楽天GORAのプラン料金（総額）です。在庫・料金は変動するため、
        予約ページで最新情報を確認してください。
      </p>

      {loading && (
        <p className="mt-4 rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-600">
          プランを取得中…
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          プランの取得に失敗しました：{error}
        </p>
      )}

      {!loading && sorted.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {sorted.map(({ course, coursePlans, minPrice }) => {
            const plans = [...(coursePlans?.plans ?? [])].sort(
              comparePlansByPrice
            );
            const shown = plans.slice(0, MAX_PLANS_SHOWN);
            const rest = plans.length - shown.length;
            return (
              <article
                key={course.id}
                className={`rounded-lg border bg-white p-4 shadow-sm ${
                  course.id === cheapestId
                    ? "border-green-600 ring-1 ring-green-600"
                    : "border-neutral-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold leading-snug text-neutral-900">
                    {course.name}
                  </h3>
                  {course.id === cheapestId && (
                    <span className="shrink-0 rounded-full bg-green-700 px-2 py-0.5 text-[11px] font-bold text-white">
                      最安
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  {course.evaluation != null
                    ? `★ ${course.evaluation.toFixed(1)}`
                    : "評価なし"}
                  {course.address ? ` / ${course.address}` : ""}
                </p>
                <p className="mt-2 text-lg font-bold text-green-700">
                  {minPrice != null ? formatYen(minPrice) : "料金不明"}
                  <span className="ml-1 text-xs font-normal text-neutral-500">
                    〜 / 最安プラン
                  </span>
                </p>

                {plans.length === 0 ? (
                  <p className="mt-3 rounded bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-500">
                    この日のプランが見つかりませんでした。別の日付で試してください。
                  </p>
                ) : (
                  <>
                    <ul className="mt-3">
                      {shown.map((plan) => (
                        <PlanRow
                          key={plan.key}
                          plan={plan}
                          reserveUrlFallback={
                            coursePlans?.reserveUrlPcBase ??
                            course.reserveCalUrl
                          }
                        />
                      ))}
                    </ul>
                    {rest > 0 && (
                      <p className="mt-2 text-xs text-neutral-400">
                        他 {rest} 件のプランがあります
                      </p>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
