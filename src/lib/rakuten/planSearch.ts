import "server-only";
import { goraRequest } from "./client";
import type { GoraPlanSearchResponse } from "@/lib/types/gora";

const MAX_COURSE_IDS_PER_REQUEST = 30; // 公式ドキュメント: golfCourseIdはカンマ区切りで最大30件

export interface PlanSearchParams {
  golfCourseIds: number[];
  /** GoraPlanSearchは1リクエスト1日分のみ(playDateは単一のYYYY-MM-DD) */
  playDate: string;
  sort?: string;
}

const EMPTY_PLAN_SEARCH_RESPONSE: GoraPlanSearchResponse = {
  items: [],
  count: 0,
  page: 1,
  pageCount: 0,
  hits: 0,
};

/**
 * GoraPlanSearch は該当プランがない場合に HTTP 404 {"error":"not_found",
 * "error_description":"Data Not Found"} を返す(楽天APIの仕様で、空配列ではない)。
 * これは障害ではなく「その日・そのコースにプランなし」なので空結果として扱う。
 */
function isGoraPlanNotFound(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes("GORA API error: 404 GoraPlanSearch") &&
    message.includes("not_found")
  );
}

/**
 * golfCourseId をカンマ区切りで最大30件までまとめて渡せる。
 * それを超える場合はここで分割して複数リクエストにする(いずれもレート制御キューを通る)。
 */
export async function searchPlans(
  { golfCourseIds, playDate, sort }: PlanSearchParams,
  withAffiliateId = false
): Promise<GoraPlanSearchResponse> {
  if (golfCourseIds.length === 0) {
    return { items: [], count: 0, page: 1, pageCount: 0, hits: 0 };
  }

  const chunks: number[][] = [];
  for (let i = 0; i < golfCourseIds.length; i += MAX_COURSE_IDS_PER_REQUEST) {
    chunks.push(golfCourseIds.slice(i, i + MAX_COURSE_IDS_PER_REQUEST));
  }

  const responses = await Promise.all(
    chunks.map(async (chunk) => {
      try {
        return await goraRequest<GoraPlanSearchResponse>({
          api: "GoraPlanSearch",
          withAffiliateId,
          params: {
            golfCourseId: chunk.join(","),
            playDate,
            sort,
          },
        });
      } catch (err) {
        // プランなし(404 not_found)は空結果として扱い、呼び出し元には
        // 正常な空レスポンスを返す。UI側は「この日のプランが見つかりませんでした」と表示する。
        if (isGoraPlanNotFound(err)) {
          return EMPTY_PLAN_SEARCH_RESPONSE;
        }
        throw err;
      }
    })
  );

  const merged = responses.flatMap((r) => r.items);
  return {
    items: merged,
    count: merged.length,
    page: 1,
    pageCount: 1,
    hits: merged.length,
  };
}
