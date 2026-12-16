"use client";

import { useMemo } from "react";
import { formatYen, MAX_COMPARE_COURSES } from "@/lib/ui/presets";
import { hasBookablePlan, minPlanPrice } from "@/lib/ui/normalize";
import { transportTotalKnown } from "@/lib/transport/haversine";
import type {
  CoursePlans,
  CourseSummary,
  TransportEstimate,
} from "@/lib/ui/types";

export type SortMode = "evaluation" | "price" | "name" | "total";

interface CourseResultsProps {
  courses: CourseSummary[];
  plansByCourse: Map<number, CoursePlans>;
  plansLoading: boolean;
  selectedIds: number[];
  onToggleSelect: (id: number) => void;
  sortMode: SortMode;
  onSortModeChange: (mode: SortMode) => void;
  /** コースごとの交通費試算(Haversine概算。精密計算は比較画面で行う) */
  transportByCourse: Map<number, TransportEstimate>;
  /** 「予約カレンダー」押下時にインタースティシャルを開く */
  onOpenCalendar: (course: CourseSummary) => void;
}

/** プラン最安値 + 交通費概算の総額。どちらか欠ければ null。電車・バスで運賃未取得の場合は総額を出さない。 */
function totalEstimate(
  course: CourseSummary,
  plansByCourse: Map<number, CoursePlans>,
  transportByCourse: Map<number, TransportEstimate>
): number | null {
  const minPrice = minPlanPrice(plansByCourse.get(course.id)?.plans ?? []);
  const transport = transportByCourse.get(course.id);
  if (minPrice == null || !transport) return null;
  if (!transportTotalKnown(transport)) return null;
  return minPrice + transport.totalCostYen;
}

function sortCourses(
  courses: CourseSummary[],
  plansByCourse: Map<number, CoursePlans>,
  transportByCourse: Map<number, TransportEstimate>,
  sortMode: SortMode
): CourseSummary[] {
  const sorted = [...courses];
  if (sortMode === "evaluation") {
    sorted.sort((a, b) => (b.evaluation ?? -1) - (a.evaluation ?? -1));
  } else if (sortMode === "name") {
    sorted.sort((a, b) => a.name.localeCompare(b.name, "ja"));
  } else if (sortMode === "total") {
    sorted.sort((a, b) => {
      const totalA = totalEstimate(a, plansByCourse, transportByCourse);
      const totalB = totalEstimate(b, plansByCourse, transportByCourse);
      if (totalA == null && totalB == null) return 0;
      if (totalA == null) return 1;
      if (totalB == null) return -1;
      return totalA - totalB;
    });
  } else {
    sorted.sort((a, b) => {
      const priceA = minPlanPrice(plansByCourse.get(a.id)?.plans ?? []);
      const priceB = minPlanPrice(plansByCourse.get(b.id)?.plans ?? []);
      if (priceA == null && priceB == null) return 0;
      if (priceA == null) return 1;
      if (priceB == null) return -1;
      return priceA - priceB;
    });
  }
  return sorted;
}

/**
 * ゴルフ場の検索結果一覧。カードごとに最安プラン価格と「比較に追加」チェックを出す。
 * 比較は最大3コースまで。
 */
export default function CourseResults({
  courses,
  plansByCourse,
  plansLoading,
  selectedIds,
  onToggleSelect,
  sortMode,
  onSortModeChange,
  transportByCourse,
  onOpenCalendar,
}: CourseResultsProps) {
  const sorted = useMemo(
    () => sortCourses(courses, plansByCourse, transportByCourse, sortMode),
    [courses, plansByCourse, transportByCourse, sortMode]
  );

  return (
    <section aria-label="検索結果">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-neutral-800">
          検索結果 {courses.length}件
          {selectedIds.length > 0 && (
            <span className="ml-2 text-sm font-normal text-neutral-500">
              （比較選択中 {selectedIds.length}/{MAX_COMPARE_COURSES}）
            </span>
          )}
        </h2>
        <label className="flex items-center gap-2 text-sm text-neutral-600">
          並び替え
          <select
            className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm"
            value={sortMode}
            onChange={(e) => onSortModeChange(e.target.value as SortMode)}
          >
            <option value="evaluation">評価が高い順</option>
            <option value="price">料金が安い順</option>
            <option value="total">総額が安い順（概算）</option>
            <option value="name">名前順</option>
          </select>
        </label>
      </div>

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((course) => {
          const coursePlans = plansByCourse.get(course.id);
          const minPrice = coursePlans
            ? minPlanPrice(coursePlans.plans)
            : null;
          // プラン取得済みで予約できるプランが1件もないコースは比較対象にしない。
          // 取得前（plansByCourseに未登録）のコースは不明なので対象のままにする。
          const hasPlans = coursePlans
            ? hasBookablePlan(coursePlans.plans)
            : null;
          const noPlans = hasPlans === false && !plansLoading;
          const transport = transportByCourse.get(course.id);
          const total =
            minPrice != null && transport && transportTotalKnown(transport)
              ? minPrice + transport.totalCostYen
              : null;
          const selected = selectedIds.includes(course.id);
          // プラン取得中は選択ボタンを無効化する。取得前に選べてしまうと、
          // あとで「この日のプランなし」と分かったコースが選択されたままになり、
          // 比較時に無言で外れて「1件しか出ない」ように見えるため。
          const selectDisabled =
            plansLoading ||
            (!selected && selectedIds.length >= MAX_COMPARE_COURSES) ||
            (noPlans && !selected);
          return (
            <li
              key={course.id}
              className={`overflow-hidden rounded-lg border bg-white shadow-sm ${
                selected ? "border-green-600 ring-1 ring-green-600" : "border-neutral-200"
              }`}
            >
              {course.imageUrl ? (
                // next/image は外部ドメイン設定が必要なため素の img を使う
                <img
                  src={course.imageUrl}
                  alt={course.name}
                  loading="lazy"
                  className="h-40 w-full object-cover"
                />
              ) : (
                <div className="flex h-40 w-full items-center justify-center bg-neutral-100 text-sm text-neutral-400">
                  画像なし
                </div>
              )}
              <div className="p-4">
                <h3 className="text-sm font-bold leading-snug text-neutral-900">
                  {course.name}
                </h3>
                <p className="mt-1 text-xs text-neutral-500">
                  {course.evaluation != null
                    ? `★ ${course.evaluation.toFixed(1)}`
                    : "評価なし"}
                  {course.ratingNum != null && ` (${course.ratingNum}件)`}
                  {course.highway ? ` / ${course.highway}` : ""}
                </p>
                {course.address && (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-500">
                    {course.address}
                  </p>
                )}
                <p className="mt-2 text-sm">
                  {minPrice != null ? (
                    <>
                      <span className="text-xs text-neutral-500">最安プラン </span>
                      <span className="font-bold text-green-700">
                        {formatYen(minPrice)}
                      </span>
                    </>
                  ) : plansLoading ? (
                    <span className="text-xs text-neutral-400">
                      プラン料金を確認中…
                    </span>
                  ) : noPlans ? (
                    <span className="text-xs text-neutral-400">
                      この日のプランなし
                    </span>
                  ) : (
                    <span className="text-xs text-neutral-400">
                      プラン料金は比較画面で確認
                    </span>
                  )}
                </p>
                {transport && (
                  <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                    {transport.mode === "transit" ? (
                      transport.transitFareYen != null ? (
                        <>
                          電車・バス運賃（往復）{" "}
                          {formatYen(transport.transitFareYen)}
                          {total != null && (
                            <>
                              {" / "}
                              <span className="font-bold text-neutral-700">
                                総額概算 {formatYen(total)}
                              </span>
                            </>
                          )}
                        </>
                      ) : (
                        "電車・バス運賃は比較画面で計算します"
                      )
                    ) : (
                      <>
                        交通費概算（往復・ガソリン代のみ）{" "}
                        {formatYen(transport.totalCostYen)}
                        {total != null && (
                          <>
                            {" / "}
                            <span className="font-bold text-neutral-700">
                              総額概算 {formatYen(total)}
                            </span>
                          </>
                        )}
                      </>
                    )}
                  </p>
                )}
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleSelect(course.id)}
                    disabled={selectDisabled}
                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold ${
                      selected
                        ? "bg-green-700 text-white"
                        : selectDisabled
                          ? "cursor-not-allowed bg-neutral-100 text-neutral-400"
                          : "bg-green-50 text-green-800 hover:bg-green-100"
                    }`}
                  >
                    {selected
                      ? noPlans
                        ? "比較から外す"
                        : "比較に追加済み"
                      : noPlans
                        ? "この日のプランなし"
                        : "比較に追加"}
                  </button>
                  {course.reserveCalUrl && (
                    <button
                      type="button"
                      onClick={() => onOpenCalendar(course)}
                      className="rounded-lg border border-neutral-300 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      予約カレンダー
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
