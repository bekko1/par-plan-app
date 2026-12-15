import { NextRequest, NextResponse } from "next/server";
import { searchPlans, asArray } from "@/lib/rakuten/planSearch";
import { planStocks } from "@/lib/types/gora";
import type { GoraPlan } from "@/lib/types/gora";

/**
 * 予約遷移(インタースティシャル)用の新鮮な予約URLを取得する。
 * cache_design_draft.md 2.4節の方針通り、表示直前に affiliateId 付きで
 * APIを呼び直し、アフィリエイトURLを組み立てる。キャッシュは使わない。
 *
 * GET /api/affiliate/plan?courseId=101&playDate=2026-12-19&planId=12345
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const courseId = Number(searchParams.get("courseId"));
  const playDate = searchParams.get("playDate");
  const planId = searchParams.get("planId");

  if (!courseId || !playDate || !planId) {
    return NextResponse.json(
      { status: "error", message: "courseId, playDate and planId are required" },
      { status: 400 }
    );
  }

  // RAKUTEN_AFFILIATE_ID 未設定の場合は素のURLで取得する
  // (取得自体が失敗しないようにする)。
  const withAffiliateId = Boolean(process.env.RAKUTEN_AFFILIATE_ID);

  try {
    const result = await searchPlans(
      { golfCourseIds: [courseId], playDate },
      withAffiliateId
    );
    const course = result.items[0];
    const plan = asArray<GoraPlan>(course?.planInfo).find(
      (p) => String(p.planId) === planId
    );
    const stock = plan ? planStocks(plan).find((c) => c.playDate === playDate) : undefined;
    if (!stock) {
      return NextResponse.json(
        { status: "error", message: "この日のプランが見つかりませんでした" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      status: "ok",
      urlPc: stock.reservePageUrlPC ?? null,
      urlMobile: stock.reservePageUrlMobile ?? null,
      affiliate: withAffiliateId,
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", message: (err as Error).message },
      { status: 500 }
    );
  }
}
