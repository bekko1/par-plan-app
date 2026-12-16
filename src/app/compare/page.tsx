import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import CompareContent from "@/components/CompareContent";
import SystemStatus from "@/components/SystemStatus";

/**
 * プラン比較ページ。検索画面とは別ページにすることで、
 * 比較の表示・スクロール・状態が検索画面の影響を受けない。
 * URLパラメータ(courseIds/playDate/lat/lon/radius)だけから
 * データを取得し直すため、リロードや直接URLでも同じ表示になる。
 */
export default function ComparePage() {
  return (
    <main className="flex min-h-screen flex-col bg-[#f2f7f0]">
      <header className="relative overflow-hidden">
        <Image
          src="/hero-golf.jpg"
          alt="朝のゴルフコース"
          fill
          priority
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-green-950/80 via-green-950/30 to-green-950/10" />
        <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <Link href="/" className="text-2xl font-bold text-white drop-shadow sm:text-3xl">
            パープラン
          </Link>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-green-50/90 drop-shadow">
            出発地・日程からゴルフ場を検索し、プランの総額を比較できます。
          </p>
        </div>
      </header>

      <div className="flex-1">
        <Suspense
          fallback={
            <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-neutral-600 sm:px-6">
              プランと交通費を取得中…
            </p>
          }
        >
          <CompareContent />
        </Suspense>
      </div>

      <footer className="mt-auto bg-green-950">
        <div className="mx-auto max-w-6xl px-4 py-5 text-xs leading-relaxed text-green-100/70 sm:px-6">
          <p>
            ゴルフ場・プラン情報は楽天GORA
            APIから取得しています。価格・在庫は変動するため、予約ページで最新情報を確認してください。
          </p>
          <p className="mt-1">
            パープランは旅行業者ではありません。ゴルフ場の予約・契約は楽天GORAで行われます。当サイトはゴルフ場・プランの情報を提供する情報サービスです。
          </p>
          <p className="mt-3 flex items-center gap-1.5 text-green-100/50">
            <SystemStatus showLabel />
          </p>
        </div>
      </footer>
    </main>
  );
}
