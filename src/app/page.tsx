import GolfSearchApp from "@/components/GolfSearchApp";
import SystemStatus from "@/components/SystemStatus";

/**
 * トップページ: 出発地・日程・予算からゴルフラウンドの総額最安プランを比較する。
 * 検索フォーム・結果一覧・プラン比較は GolfSearchApp(クライアントコンポーネント)に集約。
 */
export default function HomePage() {
  return (
    <main className="min-h-screen bg-neutral-50">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">
              パープラン
            </h1>
            <SystemStatus />
          </div>
          <p className="mt-1 text-sm text-neutral-600">
            出発地・日程からゴルフ場を検索し、プランの総額を比較できます。
          </p>
        </div>
      </header>

      <GolfSearchApp />

      <footer className="border-t border-neutral-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 text-xs leading-relaxed text-neutral-400 sm:px-6">
          <p>
            ゴルフ場・プラン情報は楽天GORA
            APIから取得しています。価格・在庫は変動するため、予約ページで最新情報を確認してください。
          </p>
          <p className="mt-1">
            パープランは旅行業者ではありません。ゴルフ場の予約・契約は楽天GORAで行われます。当サイトはゴルフ場・プランの情報を提供する情報サービスです。
          </p>
        </div>
      </footer>
    </main>
  );
}
