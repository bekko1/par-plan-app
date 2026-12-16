/**
 * 比較UIで使う共通型。サーバー側の型(GoraCourseSearchItem / GolfCourseRow /
 * PlanRow)とは別に、画面表示用に正規化した形を定義する。
 * APIルートはキャッシュの有無で返す形が変わる(Gora形 or DB行形)ため、
 * normalize.ts でこの形に揃えてから画面で使う。
 */

export interface SearchParams {
  departureId: string;
  latitude: number;
  longitude: number;
  playDate: string;
  radius: number;
}

export interface CourseSummary {
  id: number;
  name: string;
  abbr: string | null;
  address: string | null;
  evaluation: number | null;
  ratingNum: number | null;
  imageUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  highway: string | null;
  detailUrl: string | null;
  reserveCalUrl: string | null;
}

export interface NormalizedStock {
  status: number;
  count?: number;
  reserveUrlPc?: string;
  reserveUrlMobile?: string;
}

export interface NormalizedPlan {
  key: string;
  name: string;
  planType?: number;
  price: number | null;
  basePrice: number | null;
  lunch: boolean;
  /** true: キャディ付 / false: セルフ / null: 不明 */
  caddie: boolean | null;
  playerMin?: number;
  playerMax?: number;
  startTimeZone?: string;
  round?: number;
  /** 該当プレー日の在庫。なければ null */
  stock: NormalizedStock | null;
}

export interface CoursePlans {
  courseId: number;
  plans: NormalizedPlan[];
  stockStatus: number | null;
  reserveUrlPcBase: string | null;
}

/** 交通費の計算モード。drive: 車(ガソリン代+高速料金)、transit: 電車・バス運賃。 */
export type TransportMode = "drive" | "transit";

/**
 * 電車・バスモードの表示フラグ。Routes APIのTRANSITで運賃が取れない問題が
 * 未解決のため、一旦 false で非表示にしている。運賃が取れるようになったら
 * true に戻すだけで復活する(コード自体は残してある)。
 */
export const TRANSIT_MODE_ENABLED = false;

/** 出発地→ゴルフ場の往復交通費の試算。 */
export interface TransportEstimate {
  /** 交通費の計算モード */
  mode: TransportMode;
  /** 往復の走行距離(km)。Haversine概算時は直線距離×1.3の目安 */
  roundTripKm: number;
  /** 往復のガソリン代(円)。電車・バスモードでは 0 */
  fuelCostYen: number;
  /** 往復の高速料金(円)。精密計算でのみ取得でき、なければ null */
  tollCostYen: number | null;
  /** 往復の電車・バス運賃(円)。電車・バスモードの精密計算でのみ取得でき、なければ null */
  transitFareYen: number | null;
  /** 片道の所要時間(秒)。電車・バスモードの精密計算でのみ取得でき、なければ null */
  durationSeconds: number | null;
  /** 往復の交通費合計(円)。車: ガソリン代 + 高速料金(不明時はガソリン代のみ)。電車・バス: 運賃(未取得時は 0 で、総額には使わない) */
  totalCostYen: number;
  /** true: Routes APIによる精密計算 / false: Haversine概算 */
  precise: boolean;
}

/** ガソリン単価・燃費の設定。localStorageに保存する(サーバーには送らない)。 */
export interface FuelSettings {
  /** ガソリン単価(円/L) */
  fuelPriceYenPerLiter: number;
  /** 燃費(km/L) */
  fuelEfficiencyKmPerLiter: number;
}
