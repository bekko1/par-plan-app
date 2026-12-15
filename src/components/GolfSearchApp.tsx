"use client";

import { useRef, useState } from "react";
import SearchForm from "@/components/SearchForm";
import CourseResults from "@/components/CourseResults";
import type { SortMode } from "@/components/CourseResults";
import PlanComparison from "@/components/PlanComparison";
import SystemStatus from "@/components/SystemStatus";
import { MAX_COMPARE_COURSES } from "@/lib/ui/presets";
import { normalizeCourseItem, normalizePlanRow } from "@/lib/ui/normalize";
import type {
  CoursePlans,
  CourseSummary,
  SearchParams,
} from "@/lib/ui/types";

/** APIのエラーレスポンス {status:"error", message} から文言を抜く */
function extractMessage(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "message" in data) {
    const message = (data as { message: unknown }).message;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return fallback;
}

function extractArray(data: unknown, key: string): unknown[] {
  if (data && typeof data === "object" && key in data) {
    const value = (data as Record<string, unknown>)[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

type SearchStatus = "idle" | "searching" | "done" | "error";

/**
 * 検索フォーム → 結果一覧 → プラン比較の流れを1画面で持つクライアントコンポーネント。
 * 検索直後にプランもまとめて取得し、各コースカードに最安価格を出す。
 * プラン取得に失敗してもコース一覧は表示し続ける(警告のみ)。
 */
export default function GolfSearchApp() {
  const [lastSearch, setLastSearch] = useState<SearchParams | null>(null);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [plansByCourse, setPlansByCourse] = useState<Map<number, CoursePlans>>(
    () => new Map<number, CoursePlans>()
  );
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [sortMode, setSortMode] = useState<SortMode>("evaluation");
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [plansLoading, setPlansLoading] = useState(false);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const comparisonRef = useRef<HTMLDivElement>(null);

  const fetchPlans = async (
    courseIds: number[],
    playDate: string
  ): Promise<Map<number, CoursePlans>> => {
    const result = new Map<number, CoursePlans>();
    if (courseIds.length === 0) return result;
    const query = new URLSearchParams({
      courseIds: courseIds.join(","),
      playDate,
    });
    const res = await fetch(`/api/plans?${query.toString()}`);
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(extractMessage(data, "プランの取得に失敗しました"));
    }
    for (const row of extractArray(data, "plans")) {
      const normalized = normalizePlanRow(row, playDate);
      if (normalized) result.set(normalized.courseId, normalized);
    }
    return result;
  };

  const handleSearch = async (params: SearchParams) => {
    setLastSearch(params);
    setCourses([]);
    setPlansByCourse(new Map<number, CoursePlans>());
    setSelectedIds([]);
    setShowComparison(false);
    setPlansError(null);
    setError(null);
    setStatus("searching");
    try {
      const query = new URLSearchParams({
        lat: String(params.latitude),
        lon: String(params.longitude),
        radius: String(params.radius),
      });
      const res = await fetch(`/api/courses/search?${query.toString()}`);
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractMessage(data, "ゴルフ場の検索に失敗しました"));
      }
      const normalized = extractArray(data, "courses")
        .map((item) => normalizeCourseItem(item))
        .filter((course): course is CourseSummary => course !== null);
      setCourses(normalized);
      setStatus("done");

      if (normalized.length > 0) {
        setPlansLoading(true);
        try {
          const ids = normalized.slice(0, 30).map((course) => course.id);
          const plans = await fetchPlans(ids, params.playDate);
          setPlansByCourse(plans);
        } catch (planErr) {
          setPlansError(
            planErr instanceof Error
              ? planErr.message
              : "プランの取得に失敗しました"
          );
        } finally {
          setPlansLoading(false);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ゴルフ場の検索に失敗しました"
      );
      setStatus("error");
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((v) => v !== id);
      if (prev.length >= MAX_COMPARE_COURSES) return prev;
      return [...prev, id];
    });
  };

  const handleCompare = async () => {
    if (selectedIds.length === 0 || !lastSearch) return;
    setShowComparison(true);
    // 比較対象のプランが未取得ならここで補完する
    const missing = selectedIds.filter((id) => !plansByCourse.has(id));
    if (missing.length > 0) {
      setPlansLoading(true);
      setPlansError(null);
      try {
        const plans = await fetchPlans(missing, lastSearch.playDate);
        setPlansByCourse((prev) => {
          const next = new Map(prev);
          for (const [id, value] of plans) next.set(id, value);
          return next;
        });
      } catch (planErr) {
        setPlansError(
          planErr instanceof Error
            ? planErr.message
            : "プランの取得に失敗しました"
        );
      } finally {
        setPlansLoading(false);
      }
    }
    comparisonRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const selectedCourses = selectedIds
    .map((id) => courses.find((course) => course.id === id))
    .filter((course): course is CourseSummary => course !== undefined);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="space-y-4">
        <SystemStatus />
        <SearchForm disabled={status === "searching"} onSearch={handleSearch} />
      </div>

      {status === "error" && error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800">
          <p className="font-bold">検索に失敗しました</p>
          <p className="mt-1">{error}</p>
          <p className="mt-2 text-xs">
            楽天GORA APIキー（RAKUTEN_APPLICATION_ID /
            RAKUTEN_ACCESS_KEY）が未設定の場合、このエラーが出ます。
            <code className="rounded bg-red-100 px-1">.env.local</code>{" "}
            を設定してから再度お試しください。
          </p>
        </div>
      )}

      {status === "done" && courses.length === 0 && (
        <p className="mt-4 rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-600">
          条件に合うゴルフ場が見つかりませんでした。検索範囲を広げて試してください。
        </p>
      )}

      {status === "done" && courses.length > 0 && (
        <div className="mt-6">
          {plansError && (
            <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              プラン料金の取得に失敗しました（{plansError}
              ）。コース一覧は表示しています。比較画面で再試行できます。
            </p>
          )}
          <CourseResults
            courses={courses}
            plansByCourse={plansByCourse}
            plansLoading={plansLoading}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            sortMode={sortMode}
            onSortModeChange={setSortMode}
          />

          <div className="sticky bottom-4 mt-6 flex justify-center">
            <button
              type="button"
              onClick={handleCompare}
              disabled={selectedIds.length === 0}
              className="rounded-full bg-green-700 px-6 py-3 text-sm font-bold text-white shadow-lg hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-neutral-300"
            >
              {selectedIds.length === 0
                ? "コースを選んで比較する"
                : `${selectedIds.length}コースのプランを比較する`}
            </button>
          </div>

          {showComparison && lastSearch && (
            <div ref={comparisonRef}>
              <PlanComparison
                courses={selectedCourses}
                plansByCourse={plansByCourse}
                playDate={lastSearch.playDate}
                loading={plansLoading}
                error={plansError}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
