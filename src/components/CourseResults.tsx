"use client";

import { useMemo } from "react";
import { formatYen, MAX_COMPARE_COURSES } from "@/lib/ui/presets";
import { minPlanPrice } from "@/lib/ui/normalize";
import type { CoursePlans, CourseSummary } from "@/lib/ui/types";

export type SortMode = "evaluation" | "price" | "name";

interface CourseResultsProps {
  courses: CourseSummary[];
  plansByCourse: Map<number, CoursePlans>;
  plansLoading: boolean;
  selectedIds: number[];
  onToggleSelect: (id: number) => void;
  sortMode: SortMode;
  onSortModeChange: (mode: SortMode) => void;
}

function sortCourses(
  courses: CourseSummary[],
  plansByCourse: Map<number, CoursePlans>,
  sortMode: SortMode
): CourseSummary[] {
  const sorted = [...courses];
  if (sortMode === "evaluation") {
    sorted.sort((a, b) => (b.evaluation ?? -1) - (a.evaluation ?? -1));
  } else if (sortMode === "name") {
    sorted.sort((a, b) => a.name.localeCompare(b.name, "ja"));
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
}: CourseResultsProps) {
  const sorted = useMemo(
    () => sortCourses(courses, plansByCourse, sortMode),
    [courses, plansByCourse, sortMode]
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
          const selected = selectedIds.includes(course.id);
          const selectDisabled =
            !selected && selectedIds.length >= MAX_COMPARE_COURSES;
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
                  ) : (
                    <span className="text-xs text-neutral-400">
                      プラン料金は比較画面で確認
                    </span>
                  )}
                </p>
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
                    {selected ? "比較に追加済み" : "比較に追加"}
                  </button>
                  {course.reserveCalUrl && (
                    <a
                      href={course.reserveCalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-neutral-300 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      予約カレンダー
                    </a>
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
