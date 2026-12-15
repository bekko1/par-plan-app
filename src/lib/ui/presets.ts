/**
 * 比較UI用の定数・表示ヘルパー。
 * 出発地プリセットの緯度経度は駅周辺の概算値(検索半径の中心として使うため)。
 */

export interface DeparturePreset {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
}

export const DEPARTURE_PRESETS: DeparturePreset[] = [
  { id: "tokyo", label: "東京駅", latitude: 35.6812, longitude: 139.7671 },
  { id: "shinjuku", label: "新宿駅", latitude: 35.6896, longitude: 139.7006 },
  { id: "ikebukuro", label: "池袋駅", latitude: 35.7295, longitude: 139.7109 },
  { id: "ueno", label: "上野駅", latitude: 35.7138, longitude: 139.7773 },
  { id: "shinagawa", label: "品川駅", latitude: 35.6285, longitude: 139.7387 },
  { id: "kitasenju", label: "北千住駅", latitude: 35.7499, longitude: 139.8053 },
  { id: "yokohama", label: "横浜駅", latitude: 35.4658, longitude: 139.6228 },
  { id: "omiya", label: "大宮駅", latitude: 35.9062, longitude: 139.6239 },
  { id: "chiba", label: "千葉駅", latitude: 35.6132, longitude: 140.1133 },
  { id: "kashiwa", label: "柏駅", latitude: 35.8621, longitude: 139.9686 },
];

export const RADIUS_OPTIONS = [30, 50, 100, 150] as const;

export const MAX_COMPARE_COURSES = 3;

/** ローカル日付で YYYY-MM-DD を作る(toISOString はUTCでずれるため使わない) */
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 今日が土曜なら来週、それ以外は直近の土曜日 */
export function nextSaturdayISO(from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let add = (6 - d.getDay() + 7) % 7;
  if (add === 0) add = 7;
  d.setDate(d.getDate() + add);
  return toISODate(d);
}

export function formatYen(value: number): string {
  return `¥${value.toLocaleString("ja-JP")}`;
}

/** GoraStockStatus(1〜6)の表示ラベル。src/lib/types/gora.ts の定義に準拠。 */
export const STOCK_STATUS_LABELS: Record<number, string> = {
  1: "空きあり（リクエスト予約可）",
  2: "空きあり（リクエスト予約不可）",
  3: "お得プランあり",
  4: "GORA限定プランあり",
  5: "リクエスト予約のみ",
  6: "キャンセル待ち",
};

export function stockStatusLabel(status: number | null | undefined): string {
  if (status == null) return "在庫状況不明";
  return STOCK_STATUS_LABELS[status] ?? "在庫状況不明";
}

/** GoraPlan.planType(1:通常 2:お得 3:GORA限定)の表示ラベル */
export const PLAN_TYPE_LABELS: Record<number, string> = {
  1: "通常",
  2: "お得",
  3: "GORA限定",
};

export function planTypeLabel(planType: number | undefined): string | null {
  if (planType == null) return null;
  return PLAN_TYPE_LABELS[planType] ?? null;
}
