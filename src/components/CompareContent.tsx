"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import CompareView from "@/components/CompareView";

/**
 * /compare のURLパラメータを検証して CompareView に渡す。
 * 不正なパラメータの場合は検索トップへの案内を出す。
 */
export default function CompareContent() {
  const params = useSearchParams();
  const courseIds = (params.get("courseIds") ?? "")
    .split(",")
    .map((v) => Number(v))
    .filter((v) => Number.isInteger(v) && v > 0)
    .slice(0, 3);
  const playDate = params.get("playDate") ?? "";
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  const radius = Number(params.get("radius"));

  const valid =
    courseIds.length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(playDate) &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Number.isFinite(radius) &&
    radius > 0;

  if (!valid) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800">
          <p className="font-bold">比較するコースが指定されていません</p>
          <p className="mt-1">
            検索結果からコースを選んで比較してください。
          </p>
          <p className="mt-3">
            <Link href="/" className="font-bold text-green-700 underline">
              検索トップに戻る
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <CompareView
      courseIds={courseIds}
      playDate={playDate}
      origin={{ latitude: lat, longitude: lon }}
      radius={radius}
    />
  );
}
