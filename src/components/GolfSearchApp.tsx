"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import SearchForm from "@/components/SearchForm";
import CourseResults from "@/components/CourseResults";
import type { SortMode } from "@/components/CourseResults";
import PlanComparison from "@/components/PlanComparison";
import InterstitialModal from "@/components/InterstitialModal";
import type { InterstitialTarget } from "@/components/InterstitialModal";
import {
  FUEL_EFFICIENCY_KM_PER_LITER_DEFAULT,
  FUEL_PRICE_YEN_PER_LITER_DEFAULT,
  estimateRoundTripKm,
  fuelCostYen,
  haversineKm,
  totalTransportCostYen,
} from "@/lib/transport/haversine";
import { MAX_COMPARE_COURSES } from "@/lib/ui/presets";
import { hasBookablePlan, normalizeCourseItem, normalizePlanRow } from "@/lib/ui/normalize";
import { TRANSIT_MODE_ENABLED } from "@/lib/ui/types";
import type {
  CoursePlans,
  CourseSummary,
  FuelSettings,
  NormalizedPlan,
  SearchParams,
  TransportEstimate,
  TransportMode,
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

/** 燃費設定のlocalStorageキー。サーバーには送らない(プライバシー方針)。 */
const FUEL_SETTINGS_KEY = "parplan:transport-settings";

const DEFAULT_FUEL_SETTINGS: FuelSettings = {
  fuelPriceYenPerLiter: FUEL_PRICE_YEN_PER_LITER_DEFAULT,
  fuelEfficiencyKmPerLiter: FUEL_EFFICIENCY_KM_PER_LITER_DEFAULT,
};

function loadFuelSettings(): FuelSettings {
  try {
    const raw = localStorage.getItem(FUEL_SETTINGS_KEY);
    if (!raw) return DEFAULT_FUEL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<FuelSettings>;
    const price = Number(parsed.fuelPriceYenPerLiter);
    const efficiency = Number(parsed.fuelEfficiencyKmPerLiter);
    return {
      fuelPriceYenPerLiter:
        price >= 50 && price <= 500
          ? price
          : DEFAULT_FUEL_SETTINGS.fuelPriceYenPerLiter,
      fuelEfficiencyKmPerLiter:
        efficiency >= 3 && efficiency <= 50
          ? efficiency
          : DEFAULT_FUEL_SETTINGS.fuelEfficiencyKmPerLiter,
    };
  } catch {
    return DEFAULT_FUEL_SETTINGS;
  }
}

/** 交通費モードのlocalStorageキー。サーバーには送らない(プライバシー方針)。 */
const TRANSPORT_MODE_KEY = "parplan:transport-mode";

function loadTransportMode(): TransportMode {
  try {
    return localStorage.getItem(TRANSPORT_MODE_KEY) === "transit"
      ? "transit"
      : "drive";
  } catch {
    return "drive";
  }
}

/** プレー日の朝8時(JST)をRoutes API用のRFC3339文字列にする。 */
function playDateDepartureTime(playDate: string): string {
  return `${playDate}T08:00:00+09:00`;
}

type SearchStatus = "idle" | "searching" | "done" | "error";

/** Routes APIによる精密ルート(往復換算して保持)。車と電車・バスで別々に持つ。 */
interface PreciseRouteEntry {
  mode: TransportMode;
  roundTripKm: number;
  tollCostYen: number | null;
  /** 往復の電車・バス運賃(円)。運賃データがない場合は null */
  transitFareYen: number | null;
  /** 片道の所要時間(秒)。電車・バスのみ */
  durationSeconds: number | null;
}

function preciseRouteKey(courseId: number, mode: TransportMode): string {
  return `${courseId}:${mode}`;
}

/**
 * 検索フォーム → 結果一覧 → プラン比較の流れを1画面で持つクライアントコンポーネント。
 * 検索直後にプランもまとめて取得し、各コースカードに最安価格を出す。
 * プラン取得に失敗してもコース一覧は表示し続ける(警告のみ)。
 * 交通費は一覧ではHaversine概算、比較時にRoutes APIで精密計算する。
 * 予約リンクはすべてインタースティシャル経由で開く。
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
  // 比較時にプランなしで外したコースの案内文。無言で外れると
  // 「複数選んだのに1件しか出ない」ように見えるため、名前付きで知らせる。
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [interstitial, setInterstitial] = useState<InterstitialTarget | null>(
    null
  );
  const [fuelSettings, setFuelSettings] =
    useState<FuelSettings>(DEFAULT_FUEL_SETTINGS);
  const [fuelSettingsLoaded, setFuelSettingsLoaded] = useState(false);
  const [transportMode, setTransportMode] =
    useState<TransportMode>("drive");
  const [preciseRoutes, setPreciseRoutes] = useState<
    Map<string, PreciseRouteEntry>
  >(() => new Map<string, PreciseRouteEntry>());
  const [preciseLoading, setPreciseLoading] = useState(false);
  const [preciseUnavailable, setPreciseUnavailable] = useState(false);
  const comparisonRef = useRef<HTMLDivElement>(null);

  // 比較セクションが表示されたらそこへスクロールする。
  // setShowComparison(true) の直後に呼ぶと描画前で ref がまだ無いため、
  // ここで表示状態の変化を待ってからスクロールする。
  useEffect(() => {
    if (showComparison) {
      comparisonRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [showComparison]);

  // 燃費設定をlocalStorageから復元し、変更時に保存する。
  useEffect(() => {
    setFuelSettings(loadFuelSettings());
    setFuelSettingsLoaded(true);
  }, []);
  useEffect(() => {
    if (!fuelSettingsLoaded) return;
    try {
      localStorage.setItem(FUEL_SETTINGS_KEY, JSON.stringify(fuelSettings));
    } catch {
      // 保存失敗は無視する(表示には影響しない)
    }
  }, [fuelSettings, fuelSettingsLoaded]);

  // 交通費モードをlocalStorageから復元し、変更時に保存する。
  // 電車・バスモードは一旦非表示のため、TRANSIT_MODE_ENABLED が false の
  // ときは保存済みの transit も含め常に drive にする。
  useEffect(() => {
    setTransportMode(TRANSIT_MODE_ENABLED ? loadTransportMode() : "drive");
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(TRANSPORT_MODE_KEY, transportMode);
    } catch {
      // 保存失敗は無視する(表示には影響しない)
    }
  }, [transportMode]);

  // コースごとの交通費試算。精密ルートがあればそれを使い、
  // なければHaversine概算を使う。燃費設定の変更で再計算する。
  // 電車・バスモードでは運賃は精密計算でのみ取得できるため、
  // 未取得の間は運賃不明(transitFareYen: null)として扱う。
  const transportByCourse = useMemo(() => {
    const map = new Map<number, TransportEstimate>();
    if (!lastSearch) return map;
    for (const course of courses) {
      if (course.latitude == null || course.longitude == null) continue;
      const precise = preciseRoutes.get(
        preciseRouteKey(course.id, transportMode)
      );
      if (precise && transportMode === "transit") {
        map.set(course.id, {
          mode: "transit",
          roundTripKm: precise.roundTripKm,
          fuelCostYen: 0,
          tollCostYen: null,
          transitFareYen: precise.transitFareYen,
          durationSeconds: precise.durationSeconds,
          totalCostYen: precise.transitFareYen ?? 0,
          precise: true,
        });
        continue;
      }
      if (precise) {
        const fuel = fuelCostYen(
          precise.roundTripKm,
          fuelSettings.fuelPriceYenPerLiter,
          fuelSettings.fuelEfficiencyKmPerLiter
        );
        map.set(course.id, {
          mode: "drive",
          roundTripKm: precise.roundTripKm,
          fuelCostYen: fuel,
          tollCostYen: precise.tollCostYen,
          transitFareYen: null,
          durationSeconds: null,
          totalCostYen: totalTransportCostYen(fuel, precise.tollCostYen),
          precise: true,
        });
        continue;
      }
      const straightKm = haversineKm(
        lastSearch.latitude,
        lastSearch.longitude,
        course.latitude,
        course.longitude
      );
      const roundTripKm = estimateRoundTripKm(straightKm);
      if (transportMode === "transit") {
        map.set(course.id, {
          mode: "transit",
          roundTripKm,
          fuelCostYen: 0,
          tollCostYen: null,
          transitFareYen: null,
          durationSeconds: null,
          totalCostYen: 0,
          precise: false,
        });
        continue;
      }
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
  }, [courses, lastSearch, fuelSettings, preciseRoutes, transportMode]);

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

  /** 選択コースの精密ルートを Routes API で取得する。失敗時は概算のままにする。 */
  const fetchPreciseRoutes = async (ids: number[]) => {
    if (!lastSearch || ids.length === 0) return;
    const targets = ids.filter(
      (id) => !preciseRoutes.has(preciseRouteKey(id, transportMode))
    );
    if (targets.length === 0) return;
    setPreciseLoading(true);
    try {
      const results = await Promise.all(
        targets.map(async (id) => {
          const course = courses.find((c) => c.id === id);
          if (course?.latitude == null || course?.longitude == null) {
            return null;
          }
          try {
            const res = await fetch("/api/transport", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                origin: {
                  latitude: lastSearch.latitude,
                  longitude: lastSearch.longitude,
                },
                destination: {
                  latitude: course.latitude,
                  longitude: course.longitude,
                },
                mode: transportMode,
                ...(transportMode === "transit"
                  ? {
                      departureTime: playDateDepartureTime(
                        lastSearch.playDate
                      ),
                    }
                  : {}),
              }),
            });
            const data: unknown = await res.json().catch(() => null);
            if (
              !res.ok ||
              !data ||
              typeof (data as { distanceMeters?: unknown }).distanceMeters !==
                "number"
            ) {
              return null;
            }
            const distanceMeters = (data as { distanceMeters: number })
              .distanceMeters;
            const tollYen = (data as { tollYen?: unknown }).tollYen;
            const fareYen = (data as { fareYen?: unknown }).fareYen;
            const durationSeconds = (data as { durationSeconds?: unknown })
              .durationSeconds;
            return {
              id,
              mode: transportMode,
              roundTripKm: (distanceMeters / 1000) * 2,
              tollCostYen:
                typeof tollYen === "number" ? Math.round(tollYen * 2) : null,
              transitFareYen:
                typeof fareYen === "number" ? Math.round(fareYen * 2) : null,
              durationSeconds:
                typeof durationSeconds === "number"
                  ? durationSeconds
                  : null,
            };
          } catch {
            return null;
          }
        })
      );
      const succeeded = results.filter(
        (r): r is NonNullable<typeof r> => r !== null
      );
      if (succeeded.length === 0) {
        setPreciseUnavailable(true);
        return;
      }
      setPreciseRoutes((prev) => {
        const next = new Map(prev);
        for (const entry of succeeded) {
          next.set(preciseRouteKey(entry.id, entry.mode), {
            mode: entry.mode,
            roundTripKm: entry.roundTripKm,
            tollCostYen: entry.tollCostYen,
            transitFareYen: entry.transitFareYen,
            durationSeconds: entry.durationSeconds,
          });
        }
        return next;
      });
    } finally {
      setPreciseLoading(false);
    }
  };

  // 比較表示中に交通費モードを切り替えたら、そのモードの精密ルートを取り直す。
  useEffect(() => {
    if (!showComparison || selectedIds.length === 0) return;
    setPreciseUnavailable(false);
    void fetchPreciseRoutes(selectedIds);
    // モード切替時のみ実行する(比較対象の変更は handleCompare が担う)。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transportMode]);

  const handleSearch = async (params: SearchParams) => {
    setLastSearch(params);
    setCourses([]);
    setPlansByCourse(new Map<number, CoursePlans>());
    setSelectedIds([]);
    setShowComparison(false);
    setPlansError(null);
    setCompareNotice(null);
    setError(null);
    setStatus("searching");
    setPreciseRoutes(new Map<string, PreciseRouteEntry>());
    setPreciseUnavailable(false);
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

  const handleCompare = async () => {
    if (selectedIds.length === 0 || !lastSearch) return;
    // 比較対象のプランが未取得ならここで補完する
    let plansMap = plansByCourse;
    const missing = selectedIds.filter((id) => !plansByCourse.has(id));
    if (missing.length > 0) {
      setPlansLoading(true);
      setPlansError(null);
      try {
        const plans = await fetchPlans(missing, lastSearch.playDate);
        const next = new Map(plansByCourse);
        for (const [id, value] of plans) next.set(id, value);
        setPlansByCourse(next);
        plansMap = next;
      } catch (planErr) {
        setPlansError(
          planErr instanceof Error
            ? planErr.message
            : "プランの取得に失敗しました"
        );
        return;
      } finally {
        setPlansLoading(false);
      }
    }
    // この日に予約できるプランがないコースは比較対象から外す。
    const comparable = selectedIds.filter((id) => {
      const entry = plansMap.get(id);
      return entry ? hasBookablePlan(entry.plans) : false;
    });
    if (comparable.length === 0) {
      setPlansError(
        "選択したコースにはこの日のプランがありませんでした。別の日付で試してください。"
      );
      return;
    }
    if (comparable.length !== selectedIds.length) {
      // プランがないコースを外したことを、名前付きで知らせる。
      // 知らせずに外すと「複数選んだのに1件しか出ない」ように見える。
      const droppedNames = selectedIds
        .filter((id) => !comparable.includes(id))
        .map((id) => courses.find((c) => c.id === id)?.name ?? `コースID ${id}`);
      setCompareNotice(
        `「${droppedNames.join("」「")}」は${lastSearch.playDate}のプランがないため、比較から外しました。`
      );
      setSelectedIds(comparable);
    } else {
      setCompareNotice(null);
    }
    setShowComparison(true);
    // 比較対象の交通費を精密計算する(失敗時は概算のまま)
    void fetchPreciseRoutes(comparable);
  };

  const handleReserve = (plan: NormalizedPlan, course: CourseSummary) => {
    if (!lastSearch) return;
    setInterstitial({
      mode: "plan",
      course,
      plan,
      playDate: lastSearch.playDate,
      fallbackUrl: plan.stock?.reserveUrlPc ?? null,
    });
  };

  const handleOpenCalendar = (course: CourseSummary) => {
    setInterstitial({
      mode: "calendar",
      course,
      fallbackUrl: course.reserveCalUrl,
    });
  };

  const selectedCourses = selectedIds
    .map((id) => courses.find((course) => course.id === id))
    .filter((course): course is CourseSummary => course !== undefined);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="space-y-4">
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

          {showComparison && lastSearch && (
            <div ref={comparisonRef}>
              {compareNotice && (
                <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  {compareNotice}
                </p>
              )}
              <PlanComparison
                courses={selectedCourses}
                plansByCourse={plansByCourse}
                playDate={lastSearch.playDate}
                loading={plansLoading}
                error={plansError}
                onReserve={handleReserve}
                transportByCourse={transportByCourse}
                fuelSettings={fuelSettings}
                onFuelSettingsChange={setFuelSettings}
                transportMode={transportMode}
                onTransportModeChange={setTransportMode}
                preciseLoading={preciseLoading}
                preciseUnavailable={preciseUnavailable}
              />
            </div>
          )}
        </div>
      )}

      <InterstitialModal
        target={interstitial}
        onClose={() => setInterstitial(null)}
      />
    </div>
  );
}
