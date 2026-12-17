import "server-only";

/**
 * Google Maps Routes API による精密なルート計算。
 * extraComputations: ["TOLLS"] で実ルートに基づく高速料金を取得する
 * (NEXCO料金の自前実装は不要)。ETC割引は反映されない。
 * 料金が不確定なルートでは tollInfo が返らない場合がある。
 */

export interface LatLon {
  latitude: number;
  longitude: number;
}

export interface PreciseRoute {
  /** 片道の走行距離(m) */
  distanceMeters: number;
  /** 片道の所要時間(秒)。取得できない場合は null */
  durationSeconds: number | null;
  /** 片道の高速料金(円)。高速料金がない・不確定な場合は null */
  tollYen: number | null;
}

interface RoutesApiResponse {
  routes?: Array<{
    distanceMeters?: number;
    duration?: string;
    travelAdvisory?: {
      tollInfo?: {
        // Googleは estimatedPrice を Money の配列で返す(公式ドキュメントの
        // 応答例を参照)。単独オブジェクトで返る場合にも備えて両対応にする。
        estimatedPrice?: Money | Money[];
      };
    };
  }>;
}

/** Googleの Money 型(estimatedPrice の要素)。units+ナノで金額を表す。 */
interface Money {
  currencyCode?: string;
  units?: string;
  nanos?: number;
}

/**
 * estimatedPrice(配列または単独オブジェクト)から円換算する。
 * JPYのものを優先し、なければ先頭のものを使う。なければ null。
 */
function priceToYen(
  estimatedPrice: Money | Money[] | undefined
): number | null {
  if (estimatedPrice == null) return null;
  const list = Array.isArray(estimatedPrice)
    ? estimatedPrice
    : [estimatedPrice];
  const price =
    list.find((p) => p.currencyCode === "JPY") ?? list[0];
  if (!price || price.currencyCode !== "JPY") return null;
  return (
    Number(price.units ?? 0) + Number(price.nanos ?? 0) / 1e9
  );
}

function parseDurationSeconds(duration: string | undefined): number | null {
  if (!duration) return null;
  const seconds = parseInt(duration.replace(/s$/, ""), 10);
  return Number.isNaN(seconds) ? null : seconds;
}

export async function computePreciseRoute(
  origin: LatLon,
  destination: LatLon
): Promise<PreciseRoute> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_MAPS_API_KEY が未設定です");
  }

  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask":
        "routes.distanceMeters,routes.duration,routes.travelAdvisory.tollInfo",
    },
    body: JSON.stringify({
      origin: {
        location: {
          latLng: { latitude: origin.latitude, longitude: origin.longitude },
        },
      },
      destination: {
        location: {
          latLng: {
            latitude: destination.latitude,
            longitude: destination.longitude,
          },
        },
      },
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_AWARE",
      extraComputations: ["TOLLS"],
      // 日本の高速料金を返すには ETC パスの指定が必要な可能性があるため
      // 検証用に JP_ETC を付ける(プレビュー専用の検証。main には含めない)。
      routeModifiers: {
        vehicleInfo: { emissionType: "GASOLINE" },
        tollPasses: ["JP_ETC"],
      },
      languageCode: "ja",
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google Maps Routes API error: ${res.status} ${body}`);
  }

  const data = (await res.json()) as RoutesApiResponse;
  const route = data.routes?.[0];
  if (!route || route.distanceMeters == null) {
    throw new Error("ルートが見つかりませんでした");
  }

  const tollYen = priceToYen(
    route.travelAdvisory?.tollInfo?.estimatedPrice
  );

  return {
    distanceMeters: route.distanceMeters,
    durationSeconds: parseDurationSeconds(route.duration),
    tollYen: tollYen != null ? Math.round(tollYen) : null,
  };
}

export interface PreciseTransitRoute {
  /** 片道の移動距離(m)。電車・バスの乗車区間+徒歩を含む */
  distanceMeters: number;
  /** 片道の所要時間(秒)。取得できない場合は null */
  durationSeconds: number | null;
  /** 片道の運賃(円)。運賃データがないルートでは null */
  fareYen: number | null;
}

interface TransitRoutesApiResponse {
  routes?: Array<{
    distanceMeters?: number;
    duration?: string;
    travelAdvisory?: {
      transitFare?: {
        // estimatedPrice は Money の配列で返る(高速料金の tollInfo と同じ形)。
        estimatedPrice?: Money | Money[];
      };
    };
  }>;
}

/**
 * Google Maps Routes API による電車・バスの精密なルート計算。
 * travelMode: "TRANSIT" で運賃(travelAdvisory.transitFare)を取得する。
 * departureTime を渡すとその時刻のダイヤで計算する(未指定時は現在時刻)。
 * 最寄り駅からゴルフ場までのクラブバス・送迎は運賃に含まれない場合がある。
 */
export async function computePreciseTransitRoute(
  origin: LatLon,
  destination: LatLon,
  departureTime?: string
): Promise<PreciseTransitRoute> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_MAPS_API_KEY が未設定です");
  }

  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask":
        "routes.distanceMeters,routes.duration,routes.travel_advisory.transitFare",
    },
    body: JSON.stringify({
      origin: {
        location: {
          latLng: { latitude: origin.latitude, longitude: origin.longitude },
        },
      },
      destination: {
        location: {
          latLng: {
            latitude: destination.latitude,
            longitude: destination.longitude,
          },
        },
      },
      travelMode: "TRANSIT",
      ...(departureTime ? { departureTime } : {}),
      languageCode: "ja",
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google Maps Routes API error: ${res.status} ${body}`);
  }

  const data = (await res.json()) as TransitRoutesApiResponse;
  const route = data.routes?.[0];
  if (!route || route.distanceMeters == null) {
    // デバッグ用: Googleからの生レスポンスをエラーに含める(原因切り分け後に除去する)。
    throw new Error(
      `ルートが見つかりませんでした: ${JSON.stringify(data).slice(0, 600)}`
    );
  }

  const fareYen = priceToYen(
    route.travelAdvisory?.transitFare?.estimatedPrice
  );

  return {
    distanceMeters: route.distanceMeters,
    durationSeconds: parseDurationSeconds(route.duration),
    fareYen: fareYen != null ? Math.round(fareYen) : null,
  };
}
