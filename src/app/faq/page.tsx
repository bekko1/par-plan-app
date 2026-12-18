import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SystemStatus from "@/components/SystemStatus";

export const metadata: Metadata = {
  title: "よくある質問 | パープラン",
  description:
    "パープランのよくある質問。総額の計算方法、高速料金（ETC参考値）、電車・バス運賃が出ない理由、料金は参考価格であること、楽天GORAでの予約方法を説明します。",
};

const FAQS = [
  {
    question: "パープランとは何ですか？",
    answer:
      "ゴルフ場のプラン料金に往復交通費（ガソリン代＋高速料金）を加えた「総額」で、ゴルフラウンドのプランを比較できるサイトです。出発地とプレー日、検索範囲を入れて検索すると、総額が安い順にプランを並べて表示します。",
  },
  {
    question: "総額はどう計算されますか？",
    answer:
      "総額 ＝ 最安プラン料金 ＋ 往復交通費（ガソリン代＋高速料金）です。ガソリン代は往復の走行距離とガソリン単価・燃費から試算します。ガソリン単価と燃費はサイト上で変更でき、設定は利用者のブラウザ内にのみ保存されます。",
  },
  {
    question: "高速料金は正確な金額ですか？",
    answer:
      "高速料金はETC料金の参考値です。精密計算できた場合にのみ表示され、概算表示の場合は高速料金を含みません。実際の料金は道路状況やETC割引などによって変わるため、目安としてご利用ください。",
  },
  {
    question: "電車・バスで行く場合の運賃は表示されますか？",
    answer:
      "表示されません。Google Routes APIに日本の公共交通データがないため、電車・バス運賃の精密計算ができません。そのためパープランでは車での移動を前提とした概算（ガソリン代ベース）のみ提供しています。",
  },
  {
    question: "プランがないコースはどうなりますか？",
    answer:
      "プラン料金が取得できないコースは比較対象から外れます。比較ページには、プランがあるコースだけが表示されます。",
  },
  {
    question: "表示される料金は予約時の料金ですか？",
    answer:
      "表示されるプラン料金・在庫は参考価格です。楽天GORA APIから取得した時点のもので、価格や在庫は変動します。予約する際は、必ず楽天GORAの予約ページで最新の料金・在庫を確認してください。",
  },
  {
    question: "予約はどこでできますか？",
    answer:
      "予約は楽天GORAで行います。気に入ったプランの予約ページへ進むと、楽天GORAのサイトで予約手続きができます。パープランは旅行業者ではなく、ゴルフ場・プランの情報を提供する情報サービスです。予約・契約は楽天GORAで行われます。",
  },
];

/** FAQPage 構造化データ。AI検索・検索エンジンがQ&Aを引用できるようにする。 */
function FaqJsonLd() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

/**
 * よくある質問ページ。Q&AはAI検索・検索エンジンに引用されることを想定し、
 * FAQPage 構造化データと同一の内容を表示する。
 */
export default function FaqPage() {
  return (
    <main className="flex min-h-screen flex-col bg-[#f2f7f0]">
      <FaqJsonLd />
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
          <Link
            href="/"
            className="text-2xl font-bold text-white drop-shadow sm:text-3xl"
          >
            パープラン
          </Link>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-green-50/90 drop-shadow">
            出発地・日程からゴルフ場を検索し、プランの総額を比較できます。
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-xl font-bold text-neutral-800">よくある質問</h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          パープランの使い方や、総額の計算方法についての質問にお答えします。
        </p>

        <dl className="mt-6 space-y-4">
          {FAQS.map((faq) => (
            <div
              key={faq.question}
              className="rounded-lg border border-green-100 bg-white p-4 shadow-sm sm:p-5"
            >
              <dt className="text-sm font-bold text-green-800 sm:text-base">
                {faq.question}
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-neutral-600">
                {faq.answer}
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-8 text-sm">
          <Link href="/" className="font-bold text-green-700 underline">
            トップページに戻って検索する
          </Link>
        </p>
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
