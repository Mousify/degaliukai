# Graph Report - degalai  (2026-11-27)

## Corpus Check
- 55 files · ~114,209 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 1, .ico 1, .css 1)

## Summary
- 278 nodes · 676 edges · 19 communities (17 shown, 2 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bfd53ce4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- types.ts
- package.json
- fetchWithRetry
- compilerOptions
- next
- degalu-kaina-lt.ts
- price-estimator.ts
- react
- README.md
- AGENTS.md
- news-scraper.ts
- aggregate.ts
- types.ts
- vercel.json
- types.ts
- degalukaina-scraper.ts
- ev-stations.ts
- discounts-scraper.ts
- osm-overpass.ts

## God Nodes (most connected - your core abstractions)
1. `SourceStatus` - 29 edges
2. `aggregateFuelData()` - 27 edges
3. `fetchWithRetry()` - 27 edges
4. `FuelType` - 23 edges
5. `Station` - 20 edges
6. `react` - 20 edges
7. `lucide-react` - 19 edges
8. `next` - 16 edges
9. `compilerOptions` - 16 edges
10. `formatRelativeTimeLt()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `SourceStatusModalProps` --references--> `SourceStatus`  [EXTRACTED]
  components/SourceStatusModal.tsx → lib/types.ts
- `GET()` --calls--> `aggregateFuelData()`  [EXTRACTED]
  app/api/cron/route.ts → lib/aggregate.ts
- `GET()` --calls--> `fetchLiveDiscounts()`  [EXTRACTED]
  app/api/discounts/route.ts → lib/sources/discounts-scraper.ts
- `GET()` --calls--> `fetchFuelPricesEuNational()`  [EXTRACTED]
  app/api/national-trends/route.ts → lib/sources/fuel-prices-eu-national.ts
- `GET()` --calls--> `calculateDistance()`  [EXTRACTED]
  app/api/prices/route.ts → lib/utils.ts

## Import Cycles
- None detected.

## Communities (19 total, 2 thin omitted)

### Community 0 - "types.ts"
Cohesion: 0.16
Nodes (26): GET(), DEFAULT_SOURCE_STATUSES, HomePage(), FuelFilterBar(), FuelFilterBarProps, HeroStats(), HeroStatsProps, LeafletMapProps (+18 more)

### Community 1 - "package.json"
Cohesion: 0.05
Nodes (48): eslintConfig, dependencies, class-variance-authority@^0.7.1, clsx@^2.1.1, leaflet@^1.9.4, leaflet.markercluster@^1.5.3, lucide-react@^1.58.0, next@16.4.2 (+40 more)

### Community 2 - "fetchWithRetry"
Cohesion: 0.27
Nodes (8): fetchDegalukainosApiStations(), normalizeBrand(), fetchOpenVanPrices(), normalizeCityKey(), SAURIDA_STATION_COORDS, SauridaOfficialResult, scrapeSauridaOfficial(), fetchWithRetry()

### Community 3 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 4 - "next"
Cohesion: 0.22
Nodes (8): geistMono, geistSans, metadata, RootLayout(), viewport, ThemeProvider(), next-themes@^0.4.6, next-themes

### Community 5 - "degalu-kaina-lt.ts"
Cohesion: 0.36
Nodes (7): BRAND_SLUGS, DegaluKainaLtResult, extractPageDate(), GeoJsonFeature, normalizeBrand(), parseGeoJsonFromPage(), scrapeDegaluKainaLt()

### Community 6 - "price-estimator.ts"
Cohesion: 0.33
Nodes (6): estimateFuelPrice(), getTimeDecay(), MARKET_BOUNDS, PriceObservation, SOURCE_AUTHORITY, FuelPriceEntry

### Community 7 - "react"
Cohesion: 0.09
Nodes (29): COUNTRY_META, EuCountryPrice, FALLBACK_FX, Article, FALLBACK_ARTICLES, NaujienosPage(), Coupon, FALLBACK_COUPONS (+21 more)

### Community 8 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

### Community 10 - "news-scraper.ts"
Cohesion: 0.47
Nodes (4): GET(), Article, fetchLiveNews(), NewsResult

### Community 11 - "aggregate.ts"
Cohesion: 0.15
Nodes (15): GET(), GET(), aggregateFuelData(), addRawPriceObservation(), getObsList(), BRAND_COLORS, isSameStation(), normalizeAddress() (+7 more)

### Community 12 - "types.ts"
Cohesion: 0.24
Nodes (11): CustomFeedResult, fetchCustomFeed(), BRAND_COLORS, DegalukainosApiResult, fetchFuelPricesEu(), FuelPricesEuResult, Kurokainos24Result, CommunityPriceReport (+3 more)

### Community 14 - "types.ts"
Cohesion: 0.23
Nodes (12): GET(), FUEL_META, NationalTrendChartProps, NavbarProps, StationDetailModalProps, fetchFuelPricesEuNational(), FuelPricesEuNationalResult, generateHistoricalTrends() (+4 more)

### Community 15 - "degalukaina-scraper.ts"
Cohesion: 0.53
Nodes (5): DegalukainaScraperResult, extractBrand(), extractCity(), parseStationsFromPageHtml(), scrapeDegalukaina()

### Community 16 - "ev-stations.ts"
Cohesion: 0.40
Nodes (4): buildSeedStationList(), EvStationsResult, fetchEvChargingStations(), OPERATOR_COLORS

### Community 17 - "discounts-scraper.ts"
Cohesion: 0.43
Nodes (5): GET(), DiscountCoupon, DiscountsResult, fetchLiveDiscounts(), formatSlugToTitle()

### Community 18 - "osm-overpass.ts"
Cohesion: 0.33
Nodes (4): fetchOsmOverpassStations(), OsmOverpassResult, OsmOverpassStation, OVERPASS_MIRRORS

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `react` to `types.ts`, `package.json`, `next`, `news-scraper.ts`, `aggregate.ts`, `types.ts`, `discounts-scraper.ts`?**
  _High betweenness centrality (0.160) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.054693877551020405 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `types.ts`, `package.json`, `next`, `types.ts`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._
- **Why does `SourceStatus` connect `types.ts` to `types.ts`, `fetchWithRetry`, `degalu-kaina-lt.ts`, `react`, `aggregate.ts`, `types.ts`, `degalukaina-scraper.ts`, `ev-stations.ts`, `osm-overpass.ts`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.09407665505226481 - nodes in this community are weakly interconnected._