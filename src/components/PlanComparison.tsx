"use client";

import { useMemo } from "react";
import {
  formatYen,
  planTypeLabel,
  stockStatusLabel,
} from "@/lib/ui/presets";
import { comparePlansByPrice, minPlanPrice } from "@/lib/ui/normalize";
import {
  formatDurationMinutes,
  transportTotalKnown,
} from "@/lib/transport/haversine";
import type {
  CoursePlans,
  CourseSummary,
  FuelSettings,
  NormalizedPlan,
  TransportEstimate,
  TransportMode,
} from "@/lib/ui/types";
import { TRANSIT_MODE_ENABLED } from "@/lib/ui/types";

interface PlanComparisonProps {
  courses: CourseSummary[];
  plansByCourse: Map<number, CoursePlans>;
  playDate: string;
  loading: boolean;
  error: string | null;
  /** 「予約する」押下時にインタースティシャルを開く */
  onReserve: (plan: NormalizedPlan, course: CourseSummary) => void;
  /** コースごとの交通費試算(比較時はRoutes APIで精密計算) */
  transportByCourse: Map<number, TransportEstimate>;
  fuelSettings: FuelSettings;
  onFuelSettingsChange: (settings: FuelSettings) => void;
  /** 交通費の計算モード(車 / 電車・バス) */
  transportMode: TransportMode;
  onTransportModeChange: (mode: TransportMode) => void;
  preciseLoading: boolean;
  preciseUnavailable: boolean;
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
  course,
  onReserve,
}: {
  plan: NormalizedPlan;
  reserveUrlFallback: string | null;
  course: CourseSummary;
  onReserve: (plan: NormalizedPlan, course: CourseSummary) => void;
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
            <button
              type="button"
              onClick={() => onReserve(plan, course)}
              className="mt-1 inline-block rounded-lg bg-green-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-800"
            >
              予約する
            </button>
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
 * 選択したコースのプラン比較。総額(最安プラン + 交通費)が安い順に並べ、
 * 総額最安のコースにバッジを付ける。プランは料金順に最大5件まで表示する。
 */
export default function PlanComparison({
  courses,
  plansByCourse,
  playDate,
  loading,
  error,
  onReserve,
  transportByCourse,
  fuelSettings,
  onFuelSettingsChange,
  transportMode,
  onTransportModeChange,
  preciseLoading,
  preciseUnavailable,
}: PlanComparisonProps) {
  const sorted = useMemo(() => {
    const withPrice = courses.map((course) => {
      const coursePlans = plansByCourse.get(course.id);
      const minPrice = coursePlans ? minPlanPrice(coursePlans.plans) : null;
      const transport = transportByCourse.get(course.id);
      return {
        course,
        coursePlans,
        minPrice,
        transport,
        total:
          minPrice != null && transport && transportTotalKnown(transport)
            ? minPrice + transport.totalCostYen
            : null,
      };
    });
    withPrice.sort((a, b) => {
      // 総額で並べる。総額が出ないコースはプラン料金、それもなければ末尾。
      if (a.total != null && b.total != null) return a.total - b.total;
      if (a.total != null) return -1;
      if (b.total != null) return 1;
      if (a.minPrice == null && b.minPrice == null) return 0;
      if (a.minPrice == null) return 1;
      if (b.minPrice == null) return -1;
      return a.minPrice - b.minPrice;
    });
    return withPrice;
  }, [courses, plansByCourse, transportByCourse]);

  const cheapestId =
    sorted[0]?.total != null
      ? sorted[0]?.course.id
      : sorted[0]?.minPrice != null
        ? sorted[0]?.course.id
        : null;

  return (
    <section aria-label="プラン比較" className="mt-8">
      <h2 className="text-base font-bold text-neutral-800">
        プラン比較（{playDate}）
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-neutral-500">
        表示価格は参考価格（楽天GORAのプラン料金）です。在庫・料金は変動するため、
        予約ページで最新情報を確認してください。総額は最安プラン +
        往復の交通費
        {transportMode === "transit"
          ? "（電車・バス運賃）"
          : "（ガソリン代＋高速料金）"}
        です。
      </p>

      <div className="mt-3 flex flex-wrap items-end gap-3 rounded-lg border border-neutral-200 bg-white p-3 text-xs text-neutral-600">
        {/* 電車・バス切替は一旦非表示(TRANSIT_MODE_ENABLED が false の間は
            車モード固定)。運賃が取れるようになったらフラグを戻すだけ。 */}
        {TRANSIT_MODE_ENABLED && (
          <div
            className="flex overflow-hidden rounded-lg border border-neutral-300"
            role="group"
            aria-label="交通費の計算モード"
          >
            <button
              type="button"
              onClick={() => onTransportModeChange("drive")}
              aria-pressed={transportMode === "drive"}
              className={`px-3 py-1.5 text-xs font-bold ${
                transportMode === "drive"
                  ? "bg-green-700 text-white"
                  : "bg-white text-neutral-600 hover:bg-neutral-50"
              }`}
            >
              車
            </button>
            <button
              type="button"
              onClick={() => onTransportModeChange("transit")}
              aria-pressed={transportMode === "transit"}
              className={`px-3 py-1.5 text-xs font-bold ${
                transportMode === "transit"
                  ? "bg-green-700 text-white"
                  : "bg-white text-neutral-600 hover:bg-neutral-50"
              }`}
            >
              電車・バス
            </button>
          </div>
        )}
        {transportMode === "drive" ? (
          <>
            <label className="flex items-center gap-1.5">
              ガソリン単価
              <input
                type="number"
                min={50}
                max={500}
                value={fuelSettings.fuelPriceYenPerLiter}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  if (Number.isNaN(value)) return;
                  onFuelSettingsChange({
                    ...fuelSettings,
                    fuelPriceYenPerLiter: value,
                  });
                }}
                className="w-20 rounded border border-neutral-300 px-2 py-1 text-right text-sm"
                aria-label="ガソリン単価（円/L）"
              />
              円/L
            </label>
            <label className="flex items-center gap-1.5">
              燃費
              <input
                type="number"
                min={3}
                max={50}
                step={0.5}
                value={fuelSettings.fuelEfficiencyKmPerLiter}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  if (Number.isNaN(value)) return;
                  onFuelSettingsChange({
                    ...fuelSettings,
                    fuelEfficiencyKmPerLiter: value,
                  });
                }}
                className="w-16 rounded border border-neutral-300 px-2 py-1 text-right text-sm"
                aria-label="燃費（km/L）"
              />
              km/L
            </label>
            <span className="text-neutral-400">
              交通費は往復で試算。高速料金は精密計算でのみ表示します（ETC割引は反映されません）。
            </span>
          </>
        ) : (
          <span className="text-neutral-400">
            運賃はGoogle
            Mapsの乗換案内から取得します（プレー日8時出発で計算）。最寄り駅からゴルフ場までのクラブバス・送迎は運賃に含まれない場合があります。
          </span>
        )}
      </div>

      {preciseLoading && (
        <p className="mt-3 rounded-lg border border-neutral-200 bg-white p-3 text-xs text-neutral-600">
          交通費を精密計算中です…
        </p>
      )}
      {preciseUnavailable && (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          {transportMode === "transit"
            ? "電車・バス運賃の精密計算を利用できませんでした。運賃は総額に含まれていません。車モードに切り替えるとガソリン代ベースの概算を表示します。"
            : "交通費の精密計算を利用できませんでした。概算（直線距離ベース・高速料金なし）を表示しています。"}
        </p>
      )}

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
          {sorted.map(({ course, coursePlans, minPrice, transport, total }) => {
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
                      総額最安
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
                  {total != null ? (
                    formatYen(total)
                  ) : minPrice != null ? (
                    formatYen(minPrice)
                  ) : (
                    "料金不明"
                  )}
                  <span className="ml-1 text-xs font-normal text-neutral-500">
                    〜 / {total != null ? "総額" : "最安プラン"}
                  </span>
                </p>
                {transport && (
                  <div className="mt-2 rounded bg-neutral-50 p-2.5 text-xs leading-relaxed text-neutral-600">
                    {transport.mode === "transit" &&
                    transport.transitFareYen == null ? (
                      <p>
                        最安プラン{" "}
                        {minPrice != null ? formatYen(minPrice) : "料金不明"}
                        {" + "}
                        電車・バス運賃（往復）は取得できませんでした
                        {transport.precise ? "" : "（比較で精密計算します）"}
                      </p>
                    ) : (
                      <>
                        <p>
                          最安プラン{" "}
                          {minPrice != null ? formatYen(minPrice) : "料金不明"}
                          {" + "}
                          交通費（往復）
                          {formatYen(transport.totalCostYen)}
                          {transport.precise ? "（精密計算）" : "（概算）"}
                        </p>
                        <p className="mt-0.5 text-neutral-500">
                          {transport.mode === "transit" ? (
                            <>
                              往復 約{Math.round(transport.roundTripKm)}km /
                              電車・バス運賃{" "}
                              {transport.transitFareYen != null
                                ? formatYen(transport.transitFareYen)
                                : "不明"}
                              {" / "}
                              片道{" "}
                              {formatDurationMinutes(transport.durationSeconds)}
                            </>
                          ) : (
                            <>
                              往復 約{Math.round(transport.roundTripKm)}km /
                              ガソリン代{" "}
                              {formatYen(transport.fuelCostYen)}
                              {" / "}
                              高速料金{" "}
                              {transport.tollCostYen != null
                                ? formatYen(transport.tollCostYen)
                                : "精密計算で表示"}
                            </>
                          )}
                        </p>
                      </>
                    )}
                  </div>
                )}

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
                          course={course}
                          onReserve={onReserve}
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
