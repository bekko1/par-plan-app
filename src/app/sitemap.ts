import type { MetadataRoute } from "next";

const BASE_URL = "https://www.par-plan.net";

/**
 * 静的ルートのみを掲載するサイトマップ。
 * /compare は URLパラメータ (courseIds/playDate/lat/lon/radius) ありきの
 * ページで、パラメータなしでは内容がないため含めない。
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${BASE_URL}/`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${BASE_URL}/faq`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];
}
