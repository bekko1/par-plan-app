# par-plan (パープラン) — 本番実装 骨組み

`golf_plan_service_development_plan.md` / `cache_design_draft.md` の設計をコード化した
Next.js(App Router)+ Supabase の骨組みです。検索フォーム・結果一覧・プラン比較の
UIを実装済み(「画面（UI）」参照)。交通費計算・インターステイシャル画面はこれから。

## できていること

- Next.js 14(App Router)+ TypeScript + Tailwind の最小構成
- Supabaseクライアント(ブラウザ用 / サーバー専用の2系統、service role keyの混入防止付き)
- `supabase/schema.sql`:`cache_design_draft.md` の3テーブル設計(golf_courses /
  course_search_index / golf_plans_daily)をそのままDDL化
- 楽天GORA API(CourseSearch / CourseDetail / PlanSearch)の呼び出しラッパー
  - `applicationId` + `accessKey`(ヘッダー)の認証
  - 1秒1回のグローバルレート制御キュー + 429時の指数バックオフ
  - PlanSearchの最大30件バッチ化
- キャッシュ層(`src/lib/db/`):TTL判定(準静的7日 / エリア検索48時間 /
  日別プランは残り日数で可変)込みのリポジトリ関数
- API Routes:
  - `GET /api/health` — Supabase疎通確認
  - `GET /api/courses/search?lat=..&lon=..&radius=..` — キャッシュ確認→
    未ヒット分のみGORA API呼び出し、という`cache_design_draft.md`4節の流れを実装
  - `GET /api/plans?courseIds=..&playDate=..` — 同上のプラン取得版

## 進捗

- `GET /api/courses/search?lat=..&lon=..&radius=..` の疎通確認に成功。Rakuten GORA API から 1ページ目の `items` が正常に取得されることを確認した。
- Supabase 未構成環境でも検索結果を返すフェールバック処理を実装した。

## 2026年8月:公式ドキュメントに基づく修正

- リクエストURLを `https://openapi.rakuten.co.jp/engine/api/Gora/{API名}/20170623` に修正
  (旧スキャフォルドの `/services/api/Gora/...20170426` は仮置きの誤りだった)
- `accessKey` はクエリパラメータで送信する方式に統一(ヘッダー名を推測する必要がなくなった)
- **アフィリエイトURLの自前組み立ては不要と判明。** `affiliateId` をリクエストに含めるだけで
  レスポンス中のURL系フィールド(`golfCourseDetailUrl`/`reserveCalUrl`/
  `reservePageUrlPC`/`reservePageUrlMobile`等)がAPI側で自動的にアフィリエイトURLに
  変換されて返ってくる。旧`affiliate.ts`は削除し、`src/lib/rakuten/displayLinks.ts`
  (表示直前にaffiliateId付きでAPIを呼び直すヘルパー)に置き換えた
- `stockStatus`の意味を確定(1:空き有り/リクエスト予約可、2:空き有り/リクエスト予約不可、
  3:お得プラン、4:GORA限定プラン、5:リクエスト予約のみ、6:キャンセル待ち)。
  `isLikelyCommissionEligible()` で `stockStatus=5` を成果報酬対象外として除外する
  実装を追加(issues.md「楽天アフィリエイトGORA料率区分の確認」の一部が前進)
- `GoraGolfCourseDetail`の画像URLは配列ではなく `golfCourseImageUrl1`〜`5` の
  5個別フィールドだったため、`golfCoursesRepo.ts` のマッピングを修正
- レスポンス形式を `formatVersion=2`(フラットな`items[]`形式)に統一

## 画面（UI）

トップページ(`/`)で検索〜比較まで完結する。

- **検索フォーム**(`src/components/SearchForm.tsx`): 出発地(駅プリセット10件)・
  プレー日(初期値は直近の土曜日)・検索範囲(30/50/100/150km)を指定して検索する。
- **検索結果一覧**(`src/components/CourseResults.tsx`): コース画像・評価・住所・
  最安プラン価格を表示。並び替えは評価順 / 料金が安い順 / 名前順。
  気になるコースを最大3件まで「比較に追加」できる。
- **プラン比較**(`src/components/PlanComparison.tsx`): 選択したコースのプランを
  最安価格が安い順に並べ、最安コースにバッジを付ける。各プランに料金・
  昼食/キャディ/人数・在庫ステータス・予約リンクを表示する(料金順に最大5件)。
- **接続状態**(`src/components/SystemStatus.tsx`): `/api/health`
  でSupabaseの状態を表示する。キー未設定時は画面上に分かりやすく案内する。

検索直後にプランもまとめて取得する(`GET /api/plans`、最大30件を1リクエスト)。
プラン取得に失敗してもコース一覧は表示し続ける(警告のみ)。

`/api/courses/search` のレスポンスはキャッシュの有無で形が変わる
(Gora形 camelCase / DB行形 snake_case)ため、画面側では
`src/lib/ui/normalize.ts` で共通の `CourseSummary` / `CoursePlans` に揃えている。

### /api/plans のフォールバック追加

Supabase未構成でもプラン検索が動くよう、`/api/courses/search`
と同じ方針のフォールバックを追加した。Supabase未構成時はGORA
APIを直接呼び、`toPlanRow()` でPlanRow形に変換して返す(キャッシュ保存なし)。
Supabase構成済みの場合は従来のキャッシュ優先フローをそのまま使う。

## できていないこと / 要検証(TODO)

- 上記の修正はすべて**公式ドキュメントの記載に基づく**もので、実際のAPIキーでの
  疎通確認はまだ行っていない。`npm run dev` 後、実際の`applicationId`/`accessKey`で
  `/api/health` → `/api/courses/search` → `/api/plans` の順に動作確認すること。
- `stockStatus=1`(空き有り/リクエスト予約可)が即予約とリクエスト予約のどちらを含むかは
  ドキュメント上明確でないため、成果報酬対象の最終判定は楽天アフィリエイト事務局への
  確認結果を待つ必要がある(issues.md参照、未解決のまま)。
- 交通費計算とインターステイシャル画面を実装済み(2026-12-16、PR #1)。
  交通費は一覧ではHaversine概算(直線距離×1.3の往復・ガソリン代のみ)、
  比較時に Google Maps Routes API(`extraComputations: ["TOLLS"]`)で
  精密計算(距離・高速料金)する。`GOOGLE_MAPS_API_KEY` 未設定時は
  概算表示のままになる。ガソリン単価・燃費は画面で変更可能(localStorageに保存)。
  インタースティシャルは「予約する」「予約カレンダー」押下時に表示し、
  表示価格は参考価格として示す。遷移先URLは表示直前に
  `/api/affiliate/plan`・`/api/affiliate/course` で取得し直す。
  フッターに「旅行業者ではない」旨を固定表示している。
  検索フォーム・結果一覧・プラン比較のUIは実装済み(上記「画面（UI）」参照)。
- `src/lib/types/database.ts` は手書きの最小版。`supabase link` 後は
  `supabase gen types typescript --linked` で置き換えるのが望ましい。
- テスト・エラーハンドリングの詳細化、429実測値が確定した後のレート制御パラメータ調整。
- 公開APIルート(`/api/courses/search`、`/api/plans`)には認証・レート制限が
  一切ないため、実装を進める段階でSame-Origin/Refererチェック等の悪用対策を追加すること。

## セットアップ

```bash
npm install
cp .env.local.example .env.local
# .env.local に Supabase / 楽天GORA の各キーを設定

# Supabase側でschema.sqlを適用(SQL Editorに貼るか supabase db push)

npm run dev
```

`http://localhost:3000/api/health` でSupabase接続確認。
