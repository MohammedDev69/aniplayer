import type {
  DateParts,
  MediaDetailsBase,
  MediaKind,
  RelationBase,
  SearchResultBase,
  StreamingEpisode,
} from '../shared/types'

const ENDPOINT = 'https://graphql.anilist.co'
const REQUEST_TIMEOUT_MS = 20_000

const SEARCH_QUERY = `
query ($search: String!, $type: MediaType!) {
  Page(page: 1, perPage: 20) {
    media(search: $search, type: $type, sort: SEARCH_MATCH) {
      id
      type
      format
      status
      episodes
      chapters
      seasonYear
      startDate { year }
      averageScore
      title { romaji english native }
      coverImage { large }
    }
  }
}`

const DETAILS_QUERY = `
query ($id: Int!, $type: MediaType!) {
  Media(id: $id, type: $type) {
    id
    type
    format
    status
    episodes
    chapters
    volumes
    duration
    seasonYear
    startDate { year month day }
    averageScore
    genres
    synonyms
    description(asHtml: false)
    siteUrl
    title { romaji english native }
    coverImage { extraLarge large }
    bannerImage
    studios { nodes { name } }
    nextAiringEpisode { episode airingAt }
    streamingEpisodes { title thumbnail url site }
    relations {
      edges {
        relationType
        node {
          id
          type
          format
          status
          episodes
          chapters
          seasonYear
          startDate { year }
          title { romaji english native }
          coverImage { large }
        }
      }
    }
  }
}`

interface RawTitle {
  romaji?: string | null
  english?: string | null
  native?: string | null
}

interface RawMedia {
  id: number
  type?: string | null
  format?: string | null
  status?: string | null
  episodes?: number | null
  chapters?: number | null
  volumes?: number | null
  duration?: number | null
  seasonYear?: number | null
  startDate?: { year?: number | null; month?: number | null; day?: number | null } | null
  averageScore?: number | null
  genres?: string[] | null
  synonyms?: string[] | null
  description?: string | null
  siteUrl?: string | null
  title?: RawTitle | null
  coverImage?: { extraLarge?: string | null; large?: string | null } | null
  bannerImage?: string | null
  studios?: { nodes?: { name?: string | null }[] | null } | null
  nextAiringEpisode?: { episode: number; airingAt: number } | null
  streamingEpisodes?: { title?: string | null; thumbnail?: string | null; url?: string | null; site?: string | null }[] | null
  relations?: { edges?: { relationType?: string | null; node?: RawMedia | null }[] | null } | null
}

// الترتيب يحدد أولوية العرض في صفحة العمل
const RELATION_ORDER = ['PREQUEL', 'SEQUEL', 'SIDE_STORY', 'SPIN_OFF', 'ALTERNATIVE', 'SUMMARY', 'COMPILATION', 'PARENT', 'OTHER']

function kindFromType(type: string | null | undefined): MediaKind {
  return type === 'MANGA' ? 'manga' : 'anime'
}

function titleText(title: RawTitle | null | undefined, key: keyof RawTitle): string | null {
  const value = title?.[key]
  return typeof value === 'string' && value.trim() ? value : null
}

function totalUnits(raw: RawMedia, kind: MediaKind): number | null {
  const value = kind === 'anime' ? raw.episodes : raw.chapters
  return typeof value === 'number' && value > 0 ? value : null
}

function yearOf(raw: RawMedia): number | null {
  return raw.seasonYear ?? raw.startDate?.year ?? null
}

function dateParts(raw: RawMedia): DateParts | null {
  if (!raw.startDate) return null
  return {
    year: raw.startDate.year ?? null,
    month: raw.startDate.month ?? null,
    day: raw.startDate.day ?? null,
  }
}

function mapSearchResult(raw: RawMedia): SearchResultBase {
  const kind = kindFromType(raw.type)
  return {
    anilistId: raw.id,
    kind,
    titleRomaji: titleText(raw.title, 'romaji'),
    titleEnglish: titleText(raw.title, 'english'),
    titleNative: titleText(raw.title, 'native'),
    coverUrl: raw.coverImage?.large ?? raw.coverImage?.extraLarge ?? null,
    format: raw.format ?? null,
    status: raw.status ?? null,
    totalUnits: totalUnits(raw, kind),
    year: yearOf(raw),
    score: raw.averageScore ?? null,
  }
}

function mapRelations(raw: RawMedia, selfId: number, selfKind: MediaKind): RelationBase[] {
  const seen = new Set<number>()
  const out: RelationBase[] = []
  for (const edge of raw.relations?.edges ?? []) {
    const relationType = edge.relationType ?? ''
    const node = edge.node
    if (!node) continue
    if (!RELATION_ORDER.includes(relationType)) continue // يستبعد ADAPTATION / SOURCE / CHARACTER / CONTAINS
    const kind = kindFromType(node.type)
    if (node.id === selfId || kind !== selfKind || seen.has(node.id)) continue
    seen.add(node.id)
    out.push({
      relatedAnilistId: node.id,
      relationType,
      kind,
      titleRomaji: titleText(node.title, 'romaji'),
      titleEnglish: titleText(node.title, 'english'),
      format: node.format ?? null,
      status: node.status ?? null,
      totalUnits: totalUnits(node, kind),
      coverUrl: node.coverImage?.large ?? null,
      year: yearOf(node),
    })
  }
  out.sort((a, b) => {
    const order = RELATION_ORDER.indexOf(a.relationType) - RELATION_ORDER.indexOf(b.relationType)
    if (order !== 0) return order
    return (a.year ?? 9999) - (b.year ?? 9999) || (a.titleRomaji ?? '').localeCompare(b.titleRomaji ?? '')
  })
  return out
}

function mapDetails(raw: RawMedia): MediaDetailsBase {
  const kind = kindFromType(raw.type)
  const base = mapSearchResult(raw)
  const streamingEpisodes: StreamingEpisode[] = (raw.streamingEpisodes ?? []).map((ep) => ({
    title: ep.title ?? null,
    thumbnail: ep.thumbnail ?? null,
    url: ep.url ?? null,
    site: ep.site ?? null,
  }))
  return {
    ...base,
    coverUrl: raw.coverImage?.extraLarge ?? raw.coverImage?.large ?? null,
    bannerUrl: raw.bannerImage ?? null,
    description: raw.description ? raw.description.replace(/<[^>]+>/g, '').trim() || null : null,
    genres: (raw.genres ?? []).filter((g): g is string => typeof g === 'string'),
    synonyms: (raw.synonyms ?? []).filter((s): s is string => typeof s === 'string'),
    studios: (raw.studios?.nodes ?? [])
      .map((node) => node.name)
      .filter((name): name is string => typeof name === 'string' && name.length > 0),
    startDate: dateParts(raw),
    siteUrl: raw.siteUrl ?? null,
    duration: raw.duration ?? null,
    volumes: raw.volumes ?? null,
    nextAiringEpisode: raw.nextAiringEpisode
      ? { episode: raw.nextAiringEpisode.episode, airingAt: raw.nextAiringEpisode.airingAt }
      : null,
    relations: mapRelations(raw, raw.id, kind),
    streamingEpisodes,
  }
}

async function request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  let response: Response
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch {
    throw new Error('تعذّر الاتصال بخدمة AniList. تحقق من اتصالك بالإنترنت وحاول مجدداً.')
  }
  if (response.status === 429) {
    throw new Error('تم تجاوز حد طلبات AniList مؤقتاً. انتظر دقيقة ثم أعد المحاولة.')
  }
  if (!response.ok) {
    throw new Error(`خدمة AniList أعادت خطأ (${response.status}). حاول مجدداً.`)
  }
  const json = (await response.json()) as { data?: T; errors?: { message?: string }[] }
  if (json.errors?.length) {
    throw new Error(`AniList: ${json.errors[0]?.message ?? 'خطأ غير معروف'}`)
  }
  if (!json.data) throw new Error('استجابة غير متوقعة من AniList.')
  return json.data
}

export async function searchAnilist(query: string, kind: MediaKind): Promise<SearchResultBase[]> {
  const data = await request<{ Page?: { media?: (RawMedia | null)[] | null } | null }>(SEARCH_QUERY, {
    search: query,
    type: kind === 'manga' ? 'MANGA' : 'ANIME',
  })
  return (data.Page?.media ?? []).filter((m): m is RawMedia => Boolean(m)).map(mapSearchResult)
}

export async function fetchAnilistDetails(anilistId: number, kind: MediaKind): Promise<MediaDetailsBase> {
  const data = await request<{ Media?: RawMedia | null }>(DETAILS_QUERY, {
    id: anilistId,
    type: kind === 'manga' ? 'MANGA' : 'ANIME',
  })
  if (!data.Media) throw new Error('لم يُعثر على العمل في AniList.')
  return mapDetails(data.Media)
}
