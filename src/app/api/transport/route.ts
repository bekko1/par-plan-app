import { NextRequest, NextResponse } from "next/server";
import {
  computePreciseRoute,
  computePreciseTransitRoute,
} from "@/lib/transport/routesApi";

/**
 * 出発地→ゴルフ場の片道ルートを Google Maps Routes API で精密計算する。
 * GOOGLE_MAPS_API_KEY 未設定の場合は 503 を返す。
 * クライアントはその場合 Haversine 概算のまま表示する。
 *
 * POST /api/transport
 * body: { "origin": {"latitude": 35.68, "longitude": 139.76},
 *         "destination": {"latitude": 36.1, "longitude": 139.8},
 *         "mode": "drive" | "transit" (省略時は "drive"),
 *         "departureTime": "2026-12-19T08:00:00+09:00" (transit時のみ任意) }
 */
export async function POST(req: NextRequest) {
  const body: unknown = await req.json().catch(() => null);
  const origin = (body as { origin?: unknown } | null)?.origin;
  const destination = (body as { destination?: unknown } | null)?.destination;
  const mode = (body as { mode?: unknown } | null)?.mode;
  const departureTime = (body as { departureTime?: unknown } | null)
    ?.departureTime;

  const toLatLon = (value: unknown) => {
    if (typeof value !== "object" || value === null) return null;
    const { latitude, longitude } = value as {
      latitude?: unknown;
      longitude?: unknown;
    };
    if (typeof latitude !== "number" || typeof longitude !== "number") {
      return null;
    }
    return { latitude, longitude };
  };

  const from = toLatLon(origin);
  const to = toLatLon(destination);
  if (!from || !to) {
    return NextResponse.json(
      { status: "error", message: "origin and destination are required" },
      { status: 400 }
    );
  }

  try {
    if (mode === "transit") {
      const route = await computePreciseTransitRoute(
        from,
        to,
        typeof departureTime === "string" ? departureTime : undefined
      );
      return NextResponse.json({ status: "ok", ...route });
    }
    const route = await computePreciseRoute(from, to);
    return NextResponse.json({ status: "ok", ...route });
  } catch (err) {
    const message = (err as Error).message;
    const status = message.includes("GOOGLE_MAPS_API_KEY が未設定です")
      ? 503
      : 500;
    return NextResponse.json({ status: "error", message }, { status });
  }
}
