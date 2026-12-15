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
