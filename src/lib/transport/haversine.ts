/**
 * 交通費の概算・精密計算で使う共通ロジック。
 *
 * 2段階計算(transport_cost_design_draft.md の方針):
 * - 一覧表示: Haversine(直線距離)で概算。走行距離は直線距離×ROAD_DISTANCE_FACTORを目安とする。
 * - コース選択後: Google Maps Routes APIで精密計算(距離・高速料金)。
 *
 * 交通費は往復で試算する。ガソリン代 = 往復走行距離 ÷ 燃費 × ガソリン単価。
 * 高速料金は Routes API からのみ取得できるため、概算では含まない。
 * 高速料金はETC料金（参考値）で表示する。
 */

// 直線距離から走行距離への換算係数(道路は直線より迂回するため)。
export const ROAD_DISTANCE_FACTOR = 1.3;

// ガソリン単価の初期値(円/L)。レギュラーガソリンの全国平均を目安とした固定値。
// 将来的には fuel_prices テーブル(週次更新)から取得する。
export const FUEL_PRICE_YEN_PER_LITER_DEFAULT = 175;

// 燃費の初期値(km/L)。一般的なガソリン車を想定した固定値。
// 設計書の未決事項(固定値かユーザー入力か)は、画面で変更可能とすることで対応する。
export const FUEL_EFFICIENCY_KM_PER_LITER_DEFAULT = 15;

/** 2点間の直線距離(km)をHaversine公式で求める。 */
export function haversineKm(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(toLat - fromLat);
  const dLon = toRad(toLon - fromLon);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(fromLat)) *
      Math.cos(toRad(toLat)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

/** 直線距離(km)から往復の走行距離の目安(km)を求める。 */
export function estimateRoundTripKm(straightKm: number): number {
  return straightKm * ROAD_DISTANCE_FACTOR * 2;
}

/** 走行距離(km)からガソリン代(円)を求める。 */
export function fuelCostYen(
  distanceKm: number,
  fuelPriceYenPerLiter: number,
  fuelEfficiencyKmPerLiter: number
): number {
  if (fuelEfficiencyKmPerLiter <= 0) return 0;
  return Math.round(
    (distanceKm / fuelEfficiencyKmPerLiter) * fuelPriceYenPerLiter
  );
}

/** 往復の交通費合計(円)。高速料金が不明な場合はガソリン代のみ。 */
export function totalTransportCostYen(
  fuelCost: number,
  tollCostYen: number | null
): number {
  return fuelCost + (tollCostYen ?? 0);
}

/** 総額の計算に使える交通費が確定しているか。電車・バスで運賃が未取得なら false。 */
export function transportTotalKnown(t: {
  mode: "drive" | "transit";
  transitFareYen: number | null;
}): boolean {
  return t.mode !== "transit" || t.transitFareYen != null;
}

/** 秒を「約◯時間◯分」「約◯分」の表示にする。 */
export function formatDurationMinutes(totalSeconds: number | null): string {
  if (totalSeconds == null) return "所要時間不明";
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 60) return `約${minutes}分`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `約${hours}時間` : `約${hours}時間${rest}分`;
}
