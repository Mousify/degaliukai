import { fetchWithRetry } from '../utils';

export interface Article {
  id: string;
  title: string;
  slug: string;
  summary: string;
  category: 'trends' | 'analysis' | 'law' | 'tips' | 'ev';
  categoryLabel: string;
  categoryColor: string;
  publishedAt: string;
  uploadedAt: string;
  foundAt: string;
  readTime: string;
  author: string;
  source: string;
  sourceUrl?: string;
  isFeatured?: boolean;
  content: string[];
  keyTakeaways: string[];
  tags: string[];
}

export interface NewsResult {
  articles: Article[];
  lastChecked: string;
  count: number;
}

let cachedNews: Article[] | null = null;
let lastNewsFetch = 0;
const NEWS_CACHE_TTL = 30 * 60 * 1000; // 30 mins

// Strict fuel-only inclusion regex checked directly against the TITLE
const FUEL_TITLE_REGEX =
  /(degal|kuro\b|kuras\b|kurą\b|kuru\b|benzin|dyzel|suskystint|dujų|dujos|lpg\b|naft|brent|opec|akciz|circle k|neste|viada|orlen|saurida|jozita|baltic petroleum|emsi|elektromobil|krovimo stot|įkrovimo stot|biodegal|hvo\b|oktanin)/i;

// Exclude sponsored / off-topic articles even if they mention "kuro" or "kelionės" in passing
const EXCLUDE_TITLE_REGEX =
  /(mobilus(?:is)? internet|ryšio sprendim|priešpirkiminė|draudim|paskol|kredit|nekilnojam|krepšin|futbol|koncert|recept|orai\b|horoskop|rinkim|pirmininkavim|saugumui|policij|avarij)/i;

function isFuelRelatedTitle(title: string): boolean {
  if (!title) return false;
  if (EXCLUDE_TITLE_REGEX.test(title)) return false;
  return FUEL_TITLE_REGEX.test(title);
}

function inferCategory(text: string): {
  category: Article['category'];
  categoryLabel: string;
  categoryColor: string;
} {
  const lower = text.toLowerCase();
  if (/(elektromobil|krovimo|įkrovimo|\bev\b|ignitis on|enefit)/i.test(lower)) {
    return {
      category: 'ev',
      categoryLabel: 'Elektromobiliai',
      categoryColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    };
  }
  if (/(akciz|įstatym|mokest|co2|tarif|vyriausyb|ministerij|seim)/i.test(lower)) {
    return {
      category: 'law',
      categoryLabel: 'Teisės aktai',
      categoryColor: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
    };
  }
  if (/(sutaupyti|patarim|ekonomi|oktanin|95 ar 98|žiema|vasar)/i.test(lower)) {
    return {
      category: 'tips',
      categoryLabel: 'Patarimai',
      categoryColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    };
  }
  if (/(lea\b|agentūr|analiz|tyrim|prognoz|didmenin|naftos|brent|kodėl brangsta|skirtum|europoje|2027)/i.test(lower)) {
    return {
      category: 'analysis',
      categoryLabel: 'Rinkos analizė',
      categoryColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
    };
  }
  return {
    category: 'trends',
    categoryLabel: 'Degalų naujienos',
    categoryColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8216;/g, '‘')
    .replace(/&#8217;/g, '’')
    .replace(/&#8220;/g, '“')
    .replace(/&#8221;/g, '”')
    .replace(/&#8222;/g, '„')
    .replace(/&#8230;/g, '…')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = parseInt(code, 10);
      return !isNaN(n) ? String.fromCharCode(n) : '';
    });
}

/**
 * Extracts clean readable paragraphs from WordPress HTML content.rendered
 */
function extractParagraphsFromHtml(html: string, maxParagraphs = 12): string[] {
  if (!html) return [];
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<figure[\s\S]*?<\/figure>/gi, '')
    .replace(/<div[^>]*class="[^"]*dk-[^"]*"[\s\S]*?<\/div>/gi, '');

  const rawBlocks = [...cleaned.matchAll(/<(?:p|li|h[2-4])[^>]*>([\s\S]*?)<\/(?:p|li|h[2-4])>/gi)]
    .map((m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()))
    .filter((text) => text.length >= 35 && !/^(skaitykite daugiau|taip pat skaitykite|šaltinis:|nuotr\.)/i.test(text));

  // Deduplicate identical lines
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of rawBlocks) {
    const key = p.toLowerCase().slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(p);
    if (unique.length >= maxParagraphs) break;
  }
  return unique;
}

function estimateReadTime(paragraphs: string[]): string {
  const words = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.min(8, Math.round(words / 180)));
  return `${mins} min.`;
}

function extractKeyTakeaways(paragraphs: string[], fallback: string): string[] {
  const candidates = paragraphs
    .filter((p) => p.length >= 45 && p.length <= 180)
    .slice(0, 3);
  if (candidates.length >= 2) return candidates;
  if (fallback && fallback.length >= 25) return [fallback];
  return [];
}

function parseWpPosts(posts: any[], sourceName: string, idPrefix: string, nowIso: string, maxItems: number): Article[] {
  const results: Article[] = [];
  for (let i = 0; i < posts.length && results.length < maxItems; i++) {
    const p = posts[i];
    const rawTitle = decodeHtmlEntities(String(p?.title?.rendered || '').replace(/<[^>]+>/g, '').trim());
    if (!isFuelRelatedTitle(rawTitle)) continue;

    const rawExcerpt = decodeHtmlEntities(
      String(p?.excerpt?.rendered || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    ).slice(0, 280);

    const paragraphs = extractParagraphsFromHtml(String(p?.content?.rendered || ''), 12);
    const content = paragraphs.length > 0 ? paragraphs : rawExcerpt ? [rawExcerpt] : [rawTitle];
    const summary = rawExcerpt && rawExcerpt.length > 40 ? rawExcerpt : (content[0] || rawTitle).slice(0, 260);
    const publishedAt = p?.date ? new Date(p.date).toISOString() : nowIso;
    const cat = inferCategory(`${rawTitle} ${summary}`);
    const slug = String(p?.slug || `${idPrefix}-${p?.id || i}`);

    results.push({
      id: `${idPrefix}-${p?.id || i}`,
      title: rawTitle,
      slug,
      summary,
      category: cat.category,
      categoryLabel: cat.categoryLabel,
      categoryColor: cat.categoryColor,
      publishedAt,
      uploadedAt: nowIso,
      foundAt: nowIso,
      readTime: estimateReadTime(content),
      author: sourceName,
      source: sourceName,
      sourceUrl: p?.link || undefined,
      content,
      keyTakeaways: extractKeyTakeaways(paragraphs, summary),
      tags: [sourceName, cat.categoryLabel],
    });
  }
  return results;
}

function parseRssItems(
  xml: string,
  defaultSource: string,
  nowIso: string,
  maxItems: number
): Article[] {
  const results: Article[] = [];
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];

  for (let i = 0; i < items.length && results.length < maxItems; i++) {
    const itemXml = items[i][1];
    const titleMatch =
      itemXml.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/i) ||
      itemXml.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch =
      itemXml.match(/<link><!\[CDATA\[([\s\S]*?)\]\]><\/link>/i) ||
      itemXml.match(/<link>([\s\S]*?)<\/link>/i);
    const pubDateMatch = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const descMatch =
      itemXml.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/i) ||
      itemXml.match(/<description>([\s\S]*?)<\/description>/i);
    const sourceTagMatch = itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

    if (!titleMatch?.[1]) continue;

    let rawTitle = decodeHtmlEntities(titleMatch[1].trim());
    let sourceName = sourceTagMatch?.[1] ? decodeHtmlEntities(sourceTagMatch[1].trim()) : defaultSource;
    const dashIdx = rawTitle.lastIndexOf(' - ');
    if (dashIdx > 20 && rawTitle.length - dashIdx < 35) {
      if (!sourceTagMatch?.[1]) {
        sourceName = rawTitle.slice(dashIdx + 3).trim();
      }
      rawTitle = rawTitle.slice(0, dashIdx).trim();
    }

    // Strict TITLE check so unrelated business/politics articles can never slip in
    if (!isFuelRelatedTitle(rawTitle)) continue;

    const rawDesc = descMatch?.[1]
      ? decodeHtmlEntities(descMatch[1])
          .replace(/<[^>]*>/g, ' ')
          .replace(/https?:\/\/\S+/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : '';

    const cleanSummary =
      rawDesc &&
      rawDesc.length > 35 &&
      !/^(<a\b|href=)/i.test(rawDesc) &&
      rawDesc.toLowerCase() !== rawTitle.toLowerCase()
        ? rawDesc.slice(0, 320)
        : rawTitle;

    const link = linkMatch?.[1]?.trim() || '';
    const pubDate = pubDateMatch?.[1] ? new Date(pubDateMatch[1].trim()) : new Date();
    const publishedAt = !isNaN(pubDate.getTime()) ? pubDate.toISOString() : nowIso;
    const cat = inferCategory(`${rawTitle} ${cleanSummary}`);
    const slug = rawTitle
      .toLowerCase()
      .replace(/[^a-z0-9ąčęėįšųūž]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);

    const content =
      cleanSummary !== rawTitle
        ? [cleanSummary, 'Pilną originalų straipsnį su visomis detalėmis galite skaityti paspaudę nuorodą apačioje.']
        : ['Pilną originalų straipsnį galite skaityti paspaudę žemiau esančią nuorodą į pirminį šaltinį.'];

    results.push({
      id: `rss-${defaultSource.toLowerCase().replace(/[^a-z0-9]/g, '')}-${i}-${Date.now().toString(36).slice(-4)}`,
      title: rawTitle,
      slug: slug || `news-${i}`,
      summary: cleanSummary,
      category: cat.category,
      categoryLabel: cat.categoryLabel,
      categoryColor: cat.categoryColor,
      publishedAt,
      uploadedAt: nowIso,
      foundAt: nowIso,
      readTime: '2 min.',
      author: sourceName,
      source: sourceName,
      sourceUrl: link || undefined,
      content,
      keyTakeaways: [
        `Šaltinis: ${sourceName}`,
        cat.categoryLabel,
      ],
      tags: ['Degalai', sourceName, cat.categoryLabel],
    });
  }

  return results;
}

/**
 * Fetches live, strictly fuel-only Lithuanian news articles.
 * Prioritizes full-text articles from ReikiaKuro.lt & PigiausiasKuras.lt WP APIs,
 * supplemented by strictly title-filtered Lrytas.lt Auto & Google News LT fuel RSS.
 */
export async function fetchLiveNews(): Promise<NewsResult> {
  const now = new Date();
  const nowIso = now.toISOString();

  if (cachedNews && Date.now() - lastNewsFetch < NEWS_CACHE_TTL) {
    return {
      articles: cachedNews,
      lastChecked: new Date(lastNewsFetch).toISOString(),
      count: cachedNews.length,
    };
  }

  const uaHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept-Language': 'lt-LT,lt;q=0.9,en;q=0.8',
  };

  // Full-text fuel sites first, then strictly fuel-title-filtered RSS feeds
  const [reikiakuroRes, pigiausiasRes, lrytasRes, gnewsRes] = await Promise.allSettled([
    fetchWithRetry(
      'https://reikiakuro.lt/wp-json/wp/v2/posts?per_page=8&_fields=id,date,title,excerpt,content,link,slug',
      { headers: { ...uaHeaders, Accept: 'application/json' }, next: { revalidate: 1800 } },
      1,
      200,
      8000
    ),
    fetchWithRetry(
      'https://www.pigiausiaskuras.lt/wp-json/wp/v2/posts?per_page=10&_fields=id,date,title,excerpt,content,link,slug',
      { headers: { ...uaHeaders, Accept: 'application/json' }, next: { revalidate: 1800 } },
      1,
      200,
      8000
    ),
    fetchWithRetry(
      'https://www.lrytas.lt/rss/auto',
      { headers: uaHeaders, next: { revalidate: 1800 } },
      1,
      200,
      7000
    ),
    fetchWithRetry(
      'https://news.google.com/rss/search?q=degal%C5%B3+kainos+OR+kuro+kainos+OR+benzinas+OR+dyzelinas+when:30d&hl=lt&gl=LT&ceid=LT:lt',
      { headers: uaHeaders, next: { revalidate: 1800 } },
      1,
      200,
      7000
    ),
  ]);

  const fullTextArticles: Article[] = [];
  const rssArticles: Article[] = [];

  if (reikiakuroRes.status === 'fulfilled' && reikiakuroRes.value.ok) {
    try {
      const posts = await reikiakuroRes.value.json();
      if (Array.isArray(posts)) {
        fullTextArticles.push(...parseWpPosts(posts, 'ReikiaKuro.lt', 'reikiakuro', nowIso, 6));
      }
    } catch (e) {
      console.warn('[News Scraper] ReikiaKuro parse error:', e);
    }
  }

  if (pigiausiasRes.status === 'fulfilled' && pigiausiasRes.value.ok) {
    try {
      const posts = await pigiausiasRes.value.json();
      if (Array.isArray(posts)) {
        fullTextArticles.push(...parseWpPosts(posts, 'PigiausiasKuras.lt', 'pigiausiaskuras', nowIso, 5));
      }
    } catch (e) {
      console.warn('[News Scraper] PigiausiasKuras parse error:', e);
    }
  }

  if (lrytasRes.status === 'fulfilled' && lrytasRes.value.ok) {
    try {
      const xml = await lrytasRes.value.text();
      rssArticles.push(...parseRssItems(xml, 'Lrytas.lt Auto', nowIso, 5));
    } catch (e) {
      console.warn('[News Scraper] Lrytas Auto parse error:', e);
    }
  }

  if (gnewsRes.status === 'fulfilled' && gnewsRes.value.ok) {
    try {
      const xml = await gnewsRes.value.text();
      rssArticles.push(...parseRssItems(xml, 'Google News LT', nowIso, 6));
    } catch (e) {
      console.warn('[News Scraper] Google News parse error:', e);
    }
  }

  // Deduplicate by normalized title, keeping full-text articles ahead of headline-only RSS
  const seenTitles = new Set<string>();
  const dedupe = (list: Article[]) =>
    list.filter((a) => {
      const key = a.title.toLowerCase().replace(/[^a-z0-9ąčęėįšųūž]/g, '').slice(0, 45);
      if (seenTitles.has(key)) return false;
      seenTitles.add(key);
      return true;
    });

  const uniqueFull = dedupe(fullTextArticles).sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );
  const uniqueRss = dedupe(rssArticles).sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );

  // Curated fallback briefings (used only if live sources return few items)
  const fallbackArticles: Article[] = [
    {
      id: 'lea-kuro-kainu-savaitine-apzvalga',
      title: 'LEA savaitinė kuro kainų apžvalga: dyzelinas Lietuvoje išlieka pigiausias Baltijos šalyse',
      slug: 'lea-kuro-kainu-savaitine-apzvalga',
      summary:
        'Lietuvos energetikos agentūros (LEA) naujausi duomenys rodo, kad vidutinės degalų kainos Lietuvoje išlieka žemesnės nei Latvijoje ir Estijoje.',
      category: 'analysis',
      categoryLabel: 'LEA Analizė',
      categoryColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
      publishedAt: nowIso,
      uploadedAt: nowIso,
      foundAt: nowIso,
      readTime: '3 min.',
      author: 'Lietuvos energetikos agentūra (LEA)',
      source: 'LEA Oficiali Apžvalga (ena.lt)',
      sourceUrl: 'https://www.ena.lt',
      tags: ['LEA', 'Dyzelinas', 'Benzinas 95', 'Baltijos šalys'],
      keyTakeaways: [
        'Dyzelino kaina Lietuvoje vidutiniškai išlieka mažesnė nei Latvijoje ir Estijoje.',
        'Didžiausia konkurencija tarp tinklų vyksta didžiųjų miestų ir magistralių (A1, A2) prieigose.',
      ],
      content: [
        'Lietuvos energetikos agentūra (LEA) kiekvieną savaitę atlieka degalų kainų stebėseną Baltijos šalyse ir kaimyninėse valstybėse.',
        'Vairuotojams rekomenduojama stebėti degalinių lojalumo akcijas ir savaitgalio pasiūlymus, kuomet realus kainų skirtumas tarp tinklų gali siekti 10–15 centų už litrą.',
      ],
    },
  ];

  const combined = [...uniqueFull, ...uniqueRss].slice(0, 18);
  const finalList = combined.length > 0 ? combined : fallbackArticles;

  // Feature the newest full-text article first if available
  finalList[0].isFeatured = true;

  cachedNews = finalList;
  lastNewsFetch = Date.now();

  return {
    articles: finalList,
    lastChecked: nowIso,
    count: finalList.length,
  };
}
