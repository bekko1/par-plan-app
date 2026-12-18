import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.par-plan.net"),
  title: "パープラン | Par Plan",
  description: "出発地からの総額でゴルフラウンドプランを比較",
  alternates: { canonical: "/" },
  openGraph: {
    title: "パープラン | Par Plan",
    description: "出発地からの総額でゴルフラウンドプランを比較",
    url: "https://www.par-plan.net/",
    siteName: "パープラン",
    locale: "ja_JP",
    type: "website",
  },
};

/** WebSite 構造化データ。AI検索・検索エンジン向けのサイト情報。 */
function WebsiteJsonLd() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "パープラン",
    alternateName: "Par Plan",
    url: "https://www.par-plan.net/",
    inLanguage: "ja",
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body>
        <WebsiteJsonLd />
        {children}
      </body>
    </html>
  );
}
