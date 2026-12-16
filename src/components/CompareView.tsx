"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PlanComparison from "@/components/PlanComparison";
import InterstitialModal from "@/components/InterstitialModal";
import type { InterstitialTarget } from "@/components/InterstitialModal";
import {
  estimateRoundTripKm,
  fuelCostYen,
  haversineKm,
  totalTransportCostYen,
} from "@/lib/transport/haversine";
import { hasBookablePlan, normalizeCourseItem, normalizePlanRow } from "@/lib/ui/normalize";
import {
  DEFAULT_FUEL_SETTINGS,
  loadFuelSettings,
  saveFuelSettings,
} from "@/lib/ui/fuelSettings";
import type {
  CoursePlans,
  CourseSummary,
  FuelSettings,
  NormalizedPlan,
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

/** Routes APIによる精密ルート(往復換算)。車モードのみ。 */
interface PreciseRouteEntry {
  roundTripKm: number;
  tollCostYen: number | null;
}

export interface CompareViewProps {
  /** 比較するコースID(最大3件)。URLの順序を保つ。 */
  courseIds: number[];
  playDate: string;
  origin: { latitude: number; longitude: number };
  /** コース情報の再取得に使う検索範囲(km)。 */
  radius: number;
}

/**
 * 比較専用ページの中身。URLパラメータだけから
 * コース情報・プラン・精密ルートを取得し直すため、
 * 検索画面の状態に依存しない。リロードや直接URLでも同じ表示になる。
 * 比較時にプランがないコースは外し、名前付きで案内する。
 */
export default function CompareView({
  courseIds,
  playDate,
  origin,
  radius,
}: CompareViewProps) {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [plansByCourse, setPlansByCourse] = useState<
    Map<number, CoursePlans>
  >(() => new Map<number, CoursePlans>());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preciseRoutes, setPreciseRoutes] = useState<
    Map<number, PreciseRouteEntry>
  >(() => new Map<number, PreciseRouteEntry>());
  const [preciseLoading, setPreciseLoading] = useState(false);
  const [preciseUnavailable, setPreciseUnavailable] = useState(false);
  const [fuelSettings, setFuelSettings] = useState<FuelSettings>(
    DEFAULT_FUEL_SETTINGS
  );
  const [interstitial, setInterstitial] = useState<InterstitialTarget | null>(
    null
  );

  // 燃費設定をlocalStorageから復元し、変更時に保存する。
  useEffect(() => {
    setFuelSettings(loadFuelSettings());
  }, []);
  useEffect(() => {
    saveFuelSettings(fuelSettings);
  }, [fuelSettings]);

  const courseIdsKey = courseIds.join(",");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      setNotice(null);
      setPreciseUnavailable(false);
      try {
        // コース情報とプランを並行して取得する。
        const [coursesRes, plansRes] = await Promise.all([
          fetch(
            `/api/courses/search?${new URLSearchParams({
              lat: String(origin.latitude),
              lon: String(origin.longitude),
              radius: String(radius),
            }).toString()}`
          ),
          fetch(
            `/api/plans?${new URLSearchParams({
              courseIds: courseIdsKey,
              playDate,
            }).toString()}`
          ),
        ]);
        const coursesData: unknown = await coursesRes.json().catch(() => null);
        if (!coursesRes.ok) {
          throw new Error(
            extractMessage(coursesData, "ゴルフ場の検索に失敗しました")
          );
        }
        const plansData: unknown = await plansRes.json().catch(() => null);
        if (!plansRes.ok) {
          throw new Error(
            extractMessage(plansData, "プランの取得に失敗しました")
          );
        }
        if (cancelled) return;

        const byId = new Map<number, CourseSummary>();
        for (const item of extractArray(coursesData, "courses")) {
          const course = normalizeCourseItem(item);
          if (course) byId.set(course.id, course);
        }
        // URLで指定された順序で並べる。取得できなかったIDは除外する。
        const found = courseIds
          .map((id) => byId.get(id))
          .filter(
            (course): course is CourseSummary => course !== undefined
          );

        const plansMap = new Map<number, CoursePlans>();
        for (const row of extractArray(plansData, "plans")) {
          const normalized = normalizePlanRow(row, playDate);
          if (normalized) plansMap.set(normalized.courseId, normalized);
        }

        // この日に予約できるプランがあるコースだけを比較対象にする。
        const comparable = found.filter((course) => {
          const entry = plansMap.get(course.id);
          return entry ? hasBookablePlan(entry.plans) : false;
        });
        if (comparable.length === 0) {
          setCourses([]);
          setPlansByCourse(plansMap);
          setError(
            "選択したコースにはこの日のプランがありませんでした。別の日付で試してください。"
          );
          return;
        }
        if (comparable.length !== found.length) {
          const dropped = found
            .filter((course) => !comparable.includes(course))
            .map((course) => course.name);
          setNotice(
            `「${dropped.join("」「")}」は${playDate}のプランがないため、比較から外しました。`
          );
        }
        setCourses(comparable);
        setPlansByCourse(plansMap);

        // 比較対象の交通費を精密計算する(失敗時は概算のまま)。
        setPreciseLoading(true);
        try {
          const results = await Promise.all(
            comparable.map(async (course) => {
              if (course.latitude == null || course.longitude == null) {
                return null;
              }
              try {
                const res = await fetch("/api/transport", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    origin: {
                      latitude: origin.latitude,
                      longitude: origin.longitude,
                    },
                    destination: {
                      latitude: course.latitude,
                      longitude: course.longitude,
                    },
                    mode: "drive",
                  }),
                });
                const data: unknown = await res.json().catch(() => null);
                if (
                  !res.ok ||
                  !data ||
                  typeof (data as { distanceMeters?: unknown })
                    .distanceMeters !== "number"
                ) {
                  return null;
                }
                const distanceMeters = (data as { distanceMeters: number })
                  .distanceMeters;
                const tollYen = (data as { tollYen?: unknown }).tollYen;
                return {
                  id: course.id,
                  roundTripKm: (distanceMeters / 1000) * 2,
                  tollCostYen:
                    typeof tollYen === "number"
                      ? Math.round(tollYen * 2)
                      : null,
                };
              } catch {
                return null;
              }
            })
          );
          if (cancelled) return;
          const succeeded = results.filter(
            (r): r is NonNullable<typeof r> => r !== null
          );
          if (succeeded.length === 0) {
            setPreciseUnavailable(true);
          } else {
            setPreciseRoutes(() => {
              const next = new Map<number, PreciseRouteEntry>();
              for (const entry of succeeded) {
                next.set(entry.id, {
                  roundTripKm: entry.roundTripKm,
                  tollCostYen: entry.tollCostYen,
                });
              }
              return next;
            });
          }
        } finally {
          if (!cancelled) setPreciseLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "プランの取得に失敗しました"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // URLパラメータが変わったときだけ再取得する。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseIdsKey, playDate, origin.latitude, origin.longitude, radius]);

  // コースごとの交通費試算。精密ルートがあればそれを使い、
  // なければHaversine概算を使う。燃費設定の変更で再計算する。
  const transportByCourse = useMemo(() => {
    const map = new Map<number, TransportEstimate>();
    for (const course of courses) {
      if (course.latitude == null || course.longitude == null) continue;
      const precise = preciseRoutes.get(course.id);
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
        origin.latitude,
        origin.longitude,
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
  }, [courses, preciseRoutes, fuelSettings, origin.latitude, origin.longitude]);

  const handleReserve = (plan: NormalizedPlan, course: CourseSummary) => {
    setInterstitial({
      mode: "plan",
      course,
      plan,
      playDate,
      fallbackUrl: plan.stock?.reserveUrlPc ?? null,
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <p>
        <Link href="/" className="text-sm font-bold text-green-700 underline">
          ← 検索結果に戻る
        </Link>
      </p>

      {loading && (
        <p className="mt-6 rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-600">
          プランと交通費を取得中…
        </p>
      )}

      {!loading && error && (
        <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800">
          <p className="font-bold">比較できませんでした</p>
          <p className="mt-1">{error}</p>
          <p className="mt-3">
            <Link
              href="/"
              className="font-bold text-green-700 underline"
            >
              検索結果に戻って選び直す
            </Link>
          </p>
        </div>
      )}

      {!loading && !error && (
        <>
          {notice && (
            <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              {notice}
            </p>
          )}
          <PlanComparison
            courses={courses}
            plansByCourse={plansByCourse}
            playDate={playDate}
            loading={false}
            error={null}
            onReserve={handleReserve}
            transportByCourse={transportByCourse}
            fuelSettings={fuelSettings}
            onFuelSettingsChange={setFuelSettings}
            transportMode="drive"
            onTransportModeChange={() => {}}
            preciseLoading={preciseLoading}
            preciseUnavailable={preciseUnavailable}
          />
        </>
      )}

      <InterstitialModal
        target={interstitial}
        onClose={() => setInterstitial(null)}
      />
    </div>
  );
}
