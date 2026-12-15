import { NextRequest, NextResponse } from "next/server";
import {
  getFreshPlans,
  toPlanRow,
  upsertPlans,
} from "@/lib/db/golfPlansDailyRepo";
import { searchPlans } from "@/lib/rakuten/planSearch";
import { isSupabaseConfigured } from "@/lib/supabase/server";

/**
 * cache_design_draft.md 4節 手順4。未キャッシュ/TTL切れのIDのみ最大30件ずつ
 * まとめてGoraPlanSearchに渡す。
 *
 * GET /api/plans?courseIds=101,102,103&playDate=2026-09-01
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const courseIdsParam = searchParams.get("courseIds");
  const playDate = searchParams.get("playDate");

  if (!courseIdsParam || !playDate) {
    return NextResponse.json(
      { status: "error", message: "courseIds and playDate are required" },
      { status: 400 }
    );
  }

  const golfCourseIds = courseIdsParam
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => !Number.isNaN(n));

  try {
    // Supabase未構成の場合はキャッシュを介さずGORA APIを直接呼ぶ。
    // /api/courses/search と同じフォールバック方針(キャッシュなしでも検索できる)。
    // Supabase構成済みの場合は下記の既存フロー(キャッシュ優先)をそのまま使う。
    if (!isSupabaseConfigured()) {
      const result = await searchPlans({ golfCourseIds, playDate });
      const plans = result.items.map((course) => ({
        ...toPlanRow(course, playDate),
        fetched_at: new Date().toISOString(),
      }));
      return NextResponse.json({
        status: "ok",
        cacheHit: false,
        apiCalled: true,
        plans,
      });
    }

    const freshRows = await getFreshPlans(golfCourseIds, playDate);
    const freshIds = new Set(freshRows.map((r) => r.golf_course_id));
    const missingIds = golfCourseIds.filter((id) => !freshIds.has(id));

    if (missingIds.length > 0) {
      const result = await searchPlans({ golfCourseIds: missingIds, playDate });
      await upsertPlans(result.items, playDate);
    }

    const finalRows =
      missingIds.length === 0 ? freshRows : await getFreshPlans(golfCourseIds, playDate);

    return NextResponse.json({ status: "ok", plans: finalRows });
  } catch (err) {
    return NextResponse.json(
      { status: "error", message: (err as Error).message },
      { status: 500 }
    );
  }
}
