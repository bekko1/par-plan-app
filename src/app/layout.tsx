import type { Metadata } from "next";
import Script from "next/script";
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
      {/* Google tag (gtag.js) */}
      <Script
        async
        src="https://www.googletagmanager.com/gtag/js?id=G-EXL52ZFJMC"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-EXL52ZFJMC');
        `}
      </Script>
    </html>
  );
}
