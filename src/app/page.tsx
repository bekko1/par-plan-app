import Image from "next/image";
import GolfSearchApp from "@/components/GolfSearchApp";
import SystemStatus from "@/components/SystemStatus";
import { HERO_GOLF_DATA_URI } from "@/lib/heroImage";

/** ゴルフの旗のアイコン。 */
function FlagIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6 shrink-0 sm:h-7 sm:w-7"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6 21V4"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M6 4h11l-2.5 3.5L17 11H6z" fill="#dc2626" />
    </svg>
  );
}

const HOW_TO_USE = [
  {
    step: "1",
    title: "出発地・日程を選ぶ",
    text: "出発駅とプレー日、検索範囲を入れて検索します。",
  },
  {
    step: "2",
    title: "プランを比較する",
    text: "交通費込みの総額で並べ替え、最安のプランを見つけます。",
  },
  {
    step: "3",
    title: "楽天GORAで予約する",
    text: "気に入ったプランの予約ページへ進みます。",
  },
];

/**
 * トップページ: 出発地・日程・予算からゴルフラウンドの総額最安プランを比較する。
 * 検索フォーム・結果一覧・プラン比較は GolfSearchApp(クライアントコンポーネント)に集約。
 * ヘッダーは朝のゴルフコース写真のヒーロー、フッターは深いグリーンでゴルフの雰囲気に。
 */
export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col bg-[#f2f7f0]">
      <header className="relative overflow-hidden">
        <Image
          src={HERO_GOLF_DATA_URI}
          alt="朝のゴルフコース"
          fill
          priority
          unoptimized
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-green-950/80 via-green-950/30 to-green-950/10" />
        <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex items-center gap-2">
            <FlagIcon />
            <h1 className="text-2xl font-bold text-white drop-shadow sm:text-3xl">
              パープラン
            </h1>
          </div>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-green-50/90 drop-shadow sm:text-base">
            出発地・日程からゴルフ場を検索し、プランの総額を比較できます。
          </p>
        </div>
      </header>

      <div className="flex-1">
        <GolfSearchApp />

        <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
          <h2 className="text-base font-bold text-neutral-800">使い方</h2>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            {HOW_TO_USE.map((item) => (
              <li
                key={item.step}
                className="rounded-lg border border-green-100 bg-white p-4 shadow-sm"
              >
                <p className="flex items-center gap-2 text-sm font-bold text-green-800">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-green-700 text-xs text-white">
                    {item.step}
                  </span>
                  {item.title}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-neutral-500">
                  {item.text}
                </p>
              </li>
            ))}
          </ol>
        </section>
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
