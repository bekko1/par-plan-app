import { NextRequest, NextResponse } from "next/server";
import {
  getFreshPlans,
  toPlanRow,
  upsertPlans,
} from "@/lib/db/golfPlansDailyRepo";
import { searchPlans } from "@/lib/rakuten/planSearch";
import { isSupabaseConfigured } from "@/lib/supabase/server";

/**
 * RAKUTEN_AFFILIATE_ID が Vercel に設定されている場合のみ、アフィリエイトURLで取得する。
 * 未設定の場合は従来どおり素のURLで取得する(取得自体が失敗しないようにする)。
 */
function useAffiliate(): boolean {
  return Boolean(process.env.RAKUTEN_AFFILIATE_ID);
}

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
    // キャッシュが存在しないため、表示用の取得そのものがアフィリエイト付きになる。
    // Supabase構成済みの場合は下記の既存フロー(キャッシュ優先)をそのまま使う。
    if (!isSupabaseConfigured()) {
      const result = await searchPlans(
        { golfCourseIds, playDate },
        useAffiliate()
      );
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
      // キャッシュへの保存は素のURLで行う(cache_design_draft.md 2.4節:
      // アフィリエイトURLはキャッシュしない)。
      const result = await searchPlans(
        { golfCourseIds: missingIds, playDate },
        false
      );
      await upsertPlans(result.items, playDate);
    }

    const finalRows =
      missingIds.length === 0 ? freshRows : await getFreshPlans(golfCourseIds, playDate);

    // 表示用のアフィリエイトURLは、キャッシュとは別に affiliateId 付きで
    // APIを呼び直して組み立てる(cache_design_draft.md 2.4節の方針)。
    // 取得に失敗したり空だったりした場合は、キャッシュの素のURLをそのまま返す。
    if (useAffiliate()) {
      try {
        const affiliateResult = await searchPlans(
          { golfCourseIds, playDate },
          true
        );
        const affiliatePlans = affiliateResult.items.map((course) => ({
          ...toPlanRow(course, playDate),
          fetched_at: new Date().toISOString(),
        }));
        if (affiliatePlans.length > 0) {
          return NextResponse.json({ status: "ok", plans: affiliatePlans });
        }
      } catch {
        // アフィリエイト付き取得の失敗は表示を止めない。素のURLで返す。
      }
    }

    return NextResponse.json({ status: "ok", plans: finalRows });
  } catch (err) {
    return NextResponse.json(
      { status: "error", message: (err as Error).message },
      { status: 500 }
    );
  }
}
