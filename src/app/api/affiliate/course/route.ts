import { NextRequest, NextResponse } from "next/server";
import { getGolfCourseDetail } from "@/lib/rakuten/courseDetail";
import { getAffiliateCourseDetailUrl } from "@/lib/rakuten/displayLinks";

/**
 * 予約カレンダー遷移(インタースティシャル)用の新鮮なURLを取得する。
 * cache_design_draft.md 2.4節の方針通り、表示直前に affiliateId 付きで
 * APIを呼び直し、アフィリエイトURLを組み立てる。キャッシュは使わない。
 *
 * GET /api/affiliate/course?courseId=101
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const courseId = Number(searchParams.get("courseId"));

  if (!courseId) {
    return NextResponse.json(
      { status: "error", message: "courseId is required" },
      { status: 400 }
    );
  }

  // RAKUTEN_AFFILIATE_ID 未設定の場合は素のURLで取得する
  // (取得自体が失敗しないようにする)。
  const withAffiliateId = Boolean(process.env.RAKUTEN_AFFILIATE_ID);

  try {
    if (withAffiliateId) {
      const urls = await getAffiliateCourseDetailUrl(courseId, "pc");
      return NextResponse.json({
        status: "ok",
        detailUrl: urls.golfCourseDetailUrl ?? null,
        reserveCalUrl: urls.reserveCalUrl ?? null,
        affiliate: true,
      });
    }
    const detail = await getGolfCourseDetail(courseId, 0, false);
    return NextResponse.json({
      status: "ok",
      detailUrl:
        (detail as { golfCourseDetailUrl?: string }).golfCourseDetailUrl ??
        null,
      reserveCalUrl: detail.reserveCalUrl ?? null,
      affiliate: false,
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", message: (err as Error).message },
      { status: 500 }
    );
  }
}
