"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import SearchForm from "@/components/SearchForm";
import CourseResults from "@/components/CourseResults";
import type { SortMode } from "@/components/CourseResults";
import InterstitialModal from "@/components/InterstitialModal";
import type { InterstitialTarget } from "@/components/InterstitialModal";
import {
  estimateRoundTripKm,
  fuelCostYen,
  haversineKm,
  totalTransportCostYen,
} from "@/lib/transport/haversine";
import { MAX_COMPARE_COURSES } from "@/lib/ui/presets";
import { normalizeCourseItem, normalizePlanRow } from "@/lib/ui/normalize";
import {
  DEFAULT_FUEL_SETTINGS,
  loadFuelSettings,
  saveFuelSettings,
} from "@/lib/ui/fuelSettings";
import type {
  CoursePlans,
  CourseSummary,
  FuelSettings,
  SearchParams,
  TransportEstimate,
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

/**
 * 比較ページから戻ったときに検索条件と選択を復元するための
 * sessionStorageキー。サーバーには送らない。
 */
const SEARCH_STATE_KEY = "parplan:search-state";

interface SavedSearchState {
  lastSearch: SearchParams;
  selectedIds: number[];
}

function loadSavedSearchState(): SavedSearchState | null {
  try {
    const raw = sessionStorage.getItem(SEARCH_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSearchState>;
    const s = parsed.lastSearch;
    if (
      !s ||
      typeof s.latitude !== "number" ||
      typeof s.longitude !== "number" ||
      typeof s.playDate !== "string" ||
      typeof s.radius !== "number"
    ) {
      return null;
    }
    return {
      lastSearch: s,
      selectedIds: Array.isArray(parsed.selectedIds)
        ? parsed.selectedIds.filter((v) => typeof v === "number")
        : [],
    };
  } catch {
    return null;
  }
}

function saveSearchState(state: SavedSearchState): void {
  try {
    sessionStorage.setItem(SEARCH_STATE_KEY, JSON.stringify(state));
  } catch {
    // 保存失敗は無視する(表示には影響しない)
  }
}

type SearchStatus = "idle" | "searching" | "done" | "error";

/**
 * 検索フォーム → 結果一覧を持つクライアントコンポーネント。
 * 検索直後にプランもまとめて取得し、各コースカードに最安価格を出す。
 * プラン取得に失敗してもコース一覧は表示し続ける(警告のみ)。
 * 比較は別ページ /compare に遷移して行う(検索画面の状態と分離し、
 * 比較の表示・スクロールが不安定になるのを防ぐ)。
 * 一覧の交通費はHaversine概算。精密計算は比較ページで行う。
 * 予約リンクはすべてインタースティシャル経由で開く。
 */
export default function GolfSearchApp() {
  const router = useRouter();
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
  const [interstitial, setInterstitial] = useState<InterstitialTarget | null>(
    null
  );
  const [fuelSettings, setFuelSettings] =
    useState<FuelSettings>(DEFAULT_FUEL_SETTINGS);
  const [fuelSettingsLoaded, setFuelSettingsLoaded] = useState(false);
  // 比較ページから戻ったときの復元用。検索完了後に適用する。
  const pendingSelectedIdsRef = useRef<number[]>([]);
  const restoredRef = useRef(false);

  // 燃費設定をlocalStorageから復元し、変更時に保存する。
  useEffect(() => {
    setFuelSettings(loadFuelSettings());
    setFuelSettingsLoaded(true);
  }, []);
  useEffect(() => {
    if (!fuelSettingsLoaded) return;
    saveFuelSettings(fuelSettings);
  }, [fuelSettings, fuelSettingsLoaded]);

  // 比較ページから戻ったときに検索条件と選択を復元する。
  // (App Routerは戻る操作で検索画面の状態を保持しないため)
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const saved = loadSavedSearchState();
    if (!saved) return;
    pendingSelectedIdsRef.current = saved.selectedIds;
    void handleSearch(saved.lastSearch);
    // 初回マウント時のみ実行する。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 検索条件と選択を保存する。比較ページからの復元に使う。
  useEffect(() => {
    if (status !== "done" || !lastSearch) return;
    saveSearchState({ lastSearch, selectedIds });
  }, [status, lastSearch, selectedIds]);

  // コースごとの交通費試算(Haversine概算)。燃費設定の変更で再計算する。
  const transportByCourse = useMemo(() => {
    const map = new Map<number, TransportEstimate>();
    if (!lastSearch) return map;
    for (const course of courses) {
      if (course.latitude == null || course.longitude == null) continue;
      const straightKm = haversineKm(
        lastSearch.latitude,
        lastSearch.longitude,
        course.latitude,
        course.longitude
      );
      const roundTripKm = estimateRoundTripKm(straightKm);
      const fuel = fuelCostYen(
        roundTripKm,
        fuelSettings.fuelPriceYenPerLiter,
        fuelSettings.fuelEfficiencyKmPerLiter
      );
      map.set(course.id, {
        mode: "drive",
        roundTripKm,
        fuelCostYen: fuel,
        tollCostYen: null,
        transitFareYen: null,
        durationSeconds: null,
        totalCostYen: totalTransportCostYen(fuel, null),
        precise: false,
      });
    }
    return map;
  }, [courses, lastSearch, fuelSettings]);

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

      // 比較ページから戻ったときの選択を復元する。
      if (pendingSelectedIdsRef.current.length > 0) {
        const ids = new Set(normalized.map((course) => course.id));
        setSelectedIds(
          pendingSelectedIdsRef.current.filter((id) => ids.has(id))
        );
        pendingSelectedIdsRef.current = [];
      }

      if (normalized.length > 0) {
        setPlansLoading(true);
        try {
          const ids = normalized.slice(0, 30).map((course) => course.id);
          const plans = await fetchPlans(ids, params.playDate);
          // 比較ボタンからの補完取得と競合しても、後から来た方が
          // 先に取れた分を消さないようマージする（置き換えしない）。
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

  /** 比較は別ページで行う。検索条件と選択は保存済み(戻ったときに復元される)。 */
  const handleCompare = () => {
    if (selectedIds.length === 0 || !lastSearch) return;
    const query = new URLSearchParams({
      courseIds: selectedIds.join(","),
      playDate: lastSearch.playDate,
      lat: String(lastSearch.latitude),
      lon: String(lastSearch.longitude),
      radius: String(lastSearch.radius),
    });
    router.push(`/compare?${query.toString()}`);
  };

  const handleOpenCalendar = (course: CourseSummary) => {
    setInterstitial({
      mode: "calendar",
      course,
      fallbackUrl: course.reserveCalUrl,
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="space-y-4">
        <SearchForm
          disabled={status === "searching"}
          onSearch={handleSearch}
          initialParams={lastSearch}
        />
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
            transportByCourse={transportByCourse}
            onOpenCalendar={handleOpenCalendar}
          />

          <div className="sticky bottom-4 mt-6 flex justify-center">
            <button
              type="button"
              onClick={handleCompare}
              disabled={selectedIds.length === 0 || plansLoading}
              className="rounded-full bg-green-700 px-6 py-3 text-sm font-bold text-white shadow-lg hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-neutral-300"
            >
              {plansLoading
                ? "プランを取得中…"
                : selectedIds.length === 0
                ? "コースを選んで比較する"
                : `${selectedIds.length}コースのプランを比較する`}
            </button>
          </div>
        </div>
      )}

      <InterstitialModal
        target={interstitial}
        onClose={() => setInterstitial(null)}
      />
    </div>
  );
}
