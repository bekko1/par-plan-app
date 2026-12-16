/**
 * APIルートのレスポンスを画面表示用の形に正規化する。
 *
 * /api/courses/search はキャッシュの有無で返す形が変わる。
 * - Supabase未構成 or キャッシュミス: GoraCourseSearchItem[] (camelCase)
 * - キャッシュヒット: GolfCourseRow[] (snake_case)
 * /api/plans は PlanRow[] を返すが、plans 列は unknown[] (GoraPlan[]) のため
 * 実行時に形を確認してから使う。
 */
import type {
  CoursePlans,
  CourseSummary,
  NormalizedPlan,
  NormalizedStock,
} from "./types";
import { planStocks } from "@/lib/types/gora";
import type { GoraPlan } from "@/lib/types/gora";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

/**
 * レッスン専用の掲載かどうか。GORAはレッスン商品に「【レッスン】」の
 * 接頭辞を付ける（例: 【レッスン】ＧＥＮーＴＥＮコースレッスン（近畿））。
 * レッスン商品は GoraPlanSearch にプレーが存在せず常にプランなし
 * （404 not_found → 空結果）になるうえ、登録住所が運営会社の
 * オフィス（丸の内）のため交通費の計算も正しくならない。
 * ラウンドプラン比較の対象外として検索結果から除く。
 */
export function isLessonCourse(name: string): boolean {
  return name.startsWith("【レッスン】");
}

/** Gora形 or DB行形のコース1件を CourseSummary に揃える。判別できなければ null。 */
export function normalizeCourseItem(item: unknown): CourseSummary | null {
  if (!isRecord(item)) return null;

  // GoraCourseSearchItem 形 (camelCase)
  if (
    typeof item.golfCourseId === "number" &&
    typeof item.golfCourseName === "string"
  ) {
    if (isLessonCourse(item.golfCourseName)) return null;
    return {
      id: item.golfCourseId,
      name: item.golfCourseName,
      abbr: asString(item.golfCourseAbbr),
      address: asString(item.address),
      evaluation: asNumber(item.evaluation),
      ratingNum: null,
      imageUrl: asString(item.golfCourseImageUrl),
      latitude: asNumber(item.latitude),
      longitude: asNumber(item.longitude),
      highway: asString(item.highway),
      detailUrl: asString(item.golfCourseDetailUrl),
      reserveCalUrl: asString(item.reserveCalUrl),
    };
  }

  // GolfCourseRow 形 (snake_case)
  if (
    typeof item.golf_course_id === "number" &&
    typeof item.golf_course_name === "string"
  ) {
    if (isLessonCourse(item.golf_course_name)) return null;
    const imageUrls = Array.isArray(item.image_urls)
      ? item.image_urls.filter((u): u is string => typeof u === "string")
      : [];
    const imageUrl = imageUrls.length > 0 ? imageUrls[0] ?? null : null;
    return {
      id: item.golf_course_id,
      name: item.golf_course_name,
      abbr: asString(item.golf_course_abbr),
      address: asString(item.address),
      evaluation: asNumber(item.evaluation),
      ratingNum: asNumber(item.rating_num),
      imageUrl,
      latitude: asNumber(item.latitude),
      longitude: asNumber(item.longitude),
      highway: asString(item.highway),
      detailUrl: null,
      reserveCalUrl: null,
    };
  }

  return null;
}

/** 該当プレー日の在庫1件を正規化する。形が合わなければ null。 */
function normalizeStock(raw: unknown, playDate: string): NormalizedStock | null {
  if (!isRecord(raw)) return null;
  if (raw.playDate !== playDate) return null;
  const status = asNumber(raw.stockStatus);
  if (status == null) return null;
  const stock: NormalizedStock = { status };
  const count = asNumber(raw.stockCount);
  if (count != null) stock.count = count;
  const pc = asString(raw.reservePageUrlPC);
  if (pc) stock.reserveUrlPc = pc;
  const mobile = asString(raw.reservePageUrlMobile);
  if (mobile) stock.reserveUrlMobile = mobile;
  return stock;
}

/** GoraPlan 1件を正規化する。形が合わなければ null。 */
function normalizePlan(raw: unknown, playDate: string, index: number): NormalizedPlan | null {
  if (!isRecord(raw)) return null;
  // 在庫は planStocks() で取り出す（実際の API は callInfo 単独オブジェクト）。
  const stocks = planStocks(raw as unknown as GoraPlan);
  let stock: NormalizedStock | null = null;
  for (const entry of stocks) {
    const found = normalizeStock(entry, playDate);
    if (found) {
      stock = found;
      break;
    }
  }
  const planId = raw.planId != null ? String(raw.planId) : null;
  const planName = asString(raw.planName);
  return {
    key: planId ?? `${planName ?? "plan"}-${index}`,
    name: planName ?? "プラン名不明",
    planType: asNumber(raw.planType) ?? undefined,
    price: asNumber(raw.price),
    basePrice: asNumber(raw.basePrice),
    lunch: raw.lunch === 1,
    caddie:
      raw.caddie === 1 ? true : raw.caddie === 0 ? false : null,
    playerMin: asNumber(raw.playerNumMin) ?? undefined,
    playerMax: asNumber(raw.playerNumMax) ?? undefined,
    startTimeZone: asString(raw.startTimeZone) ?? undefined,
    round: asNumber(raw.round) ?? undefined,
    stock,
  };
}

/** PlanRow 1件を CoursePlans に正規化する。判別できなければ null。 */
export function normalizePlanRow(row: unknown, playDate: string): CoursePlans | null {
  if (!isRecord(row)) return null;
  if (typeof row.golf_course_id !== "number") return null;
  const rawPlans = Array.isArray(row.plans) ? row.plans : [];
  const plans: NormalizedPlan[] = [];
  rawPlans.forEach((raw, index) => {
    const plan = normalizePlan(raw, playDate, index);
    if (plan) plans.push(plan);
  });
  return {
    courseId: row.golf_course_id,
    plans,
    stockStatus: asNumber(row.stock_status),
    reserveUrlPcBase: asString(row.reserve_url_pc_base),
  };
}

/** プラン一覧の最安価格。価格なしのプランだけの場合は null。 */
export function minPlanPrice(plans: NormalizedPlan[]): number | null {
  let min: number | null = null;
  for (const plan of plans) {
    if (plan.price == null) continue;
    if (min == null || plan.price < min) min = plan.price;
  }
  return min;
}

/**
 * その日に予約できるプランがあるかどうか。
 * 価格があり、かつ該当プレー日の在庫(stock)が付いているプランが1件でもあれば true。
 * プラン自体がない／在庫がないコースは比較対象にしないための判定に使う。
 */
export function hasBookablePlan(plans: NormalizedPlan[]): boolean {
  return plans.some((plan) => plan.price != null && plan.stock != null);
}

/** 価格順(安い順)。価格なしは末尾。 */
export function comparePlansByPrice(a: NormalizedPlan, b: NormalizedPlan): number {
  if (a.price == null && b.price == null) return 0;
  if (a.price == null) return 1;
  if (b.price == null) return -1;
  return a.price - b.price;
}
