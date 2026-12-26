export type PageId = 'home' | 'anime' | 'manga' | 'settings'
export type MediaKind = 'anime' | 'manga'

export interface AppInfo {
  name: string
  version: string
  dbPath: string
  electron: string
  node: string
  chrome: string
}

export interface LibraryStats {
  titles: number
  anime: number
  manga: number
  files: number
  inProgress: number
  completed: number
}

// ===== AniList =====

export interface DateParts {
  year: number | null
  month: number | null
  day: number | null
}

export interface SearchResultBase {
  anilistId: number
  kind: MediaKind
  titleRomaji: string | null
  titleEnglish: string | null
  titleNative: string | null
  coverUrl: string | null
  format: string | null
  status: string | null
  totalUnits: number | null
  year: number | null
  score: number | null
}

export interface SearchResult extends SearchResultBase {
  inLibrary: boolean
  libraryId: number | null
}

export interface RelationBase {
  relatedAnilistId: number
  relationType: string
  kind: MediaKind
  titleRomaji: string | null
  titleEnglish: string | null
  format: string | null
  status: string | null
  totalUnits: number | null
  coverUrl: string | null
  year: number | null
}

export interface RelationInfo extends RelationBase {
  inLibrary: boolean
  libraryId: number | null
}

export interface StreamingEpisode {
  title: string | null
  thumbnail: string | null
  url: string | null
  site: string | null
}

export interface MediaDetailsBase extends SearchResultBase {
  bannerUrl: string | null
  description: string | null
  genres: string[]
  synonyms: string[]
  studios: string[]
  startDate: DateParts | null
  siteUrl: string | null
  duration: number | null
  volumes: number | null
  nextAiringEpisode: { episode: number; airingAt: number } | null
  relations: RelationBase[]
  streamingEpisodes: StreamingEpisode[]
}

export interface MediaDetails extends Omit<MediaDetailsBase, 'relations'> {
  relations: RelationInfo[]
  inLibrary: boolean
  libraryId: number | null
}

// ===== Library =====

export type EpisodeStatus = 'available' | 'missing' | 'upcoming'

export interface EpisodeSlot {
  number: number
  status: EpisodeStatus
}

export interface SourceInput {
  folderPath: string
  /** فارغ = وضع الأفلام: كل ملفات الفيديو تُعتبر الحلقة 1 */
  pattern: string
  firstExpected: number
  lastExpected: number | null
  numberOffset: number
}

export interface SourceInfo extends SourceInput {
  id: number
  titleId: number
  matchedCount: number
}

export interface EpisodeFile {
  id: number
  sourceId: number
  path: string
  fileName: string
  sizeBytes: number
  mtimeMs: number
  rawNumber: number
  numberFrom: number
  numberTo: number
}

export interface SeriesEntry {
  id: number
  anilistId: number
  titleRomaji: string | null
  titleEnglish: string | null
  titleNative: string | null
  year: number | null
  format: string | null
  kind: MediaKind
}

export interface TitleMarks {
  introStart: number | null
  introEnd: number | null
}

export interface TitlePrefs {
  audioKey: string | null
  /** null = تلقائي، 'off' = إيقاف الترجمة، غير ذلك = مفتاح المسار (اللغة/الاسم) */
  subKey: string | null
}

export interface TitleSummary {
  id: number
  anilistId: number
  kind: MediaKind
  titleRomaji: string | null
  titleEnglish: string | null
  titleNative: string | null
  coverUrl: string | null
  format: string | null
  status: string | null
  year: number | null
  totalUnits: number | null
  score: number | null
  sourceCount: number
  fileCount: number
  available: number
  missing: number
  upcoming: number
  extras: number
  /** عدد أعمال السلسلة الموجودة في المكتبة (المرتبطة بعلاقات PREQUEL/SEQUEL) */
  seriesCount: number
}

export interface TitleDetail {
  id: number
  anilistId: number
  kind: MediaKind
  titleRomaji: string | null
  titleEnglish: string | null
  titleNative: string | null
  coverUrl: string | null
  bannerUrl: string | null
  description: string | null
  genres: string[]
  studios: string[]
  synonyms: string[]
  format: string | null
  status: string | null
  totalUnits: number | null
  volumes: number | null
  year: number | null
  score: number | null
  duration: number | null
  siteUrl: string | null
  nextAiringEpisode: { episode: number; airingAt: number } | null
  relations: RelationInfo[]
  sources: SourceInfo[]
  files: EpisodeFile[]
  episodes: EpisodeSlot[]
  extras: number[]
  counts: { available: number; missing: number; upcoming: number }
  progress: UnitProgress[]
  /** كل أعمال السلسلة الموجودة في المكتبة مرتبة زمنياً (للتنقل بين المواسم) */
  series: SeriesEntry[]
  marks: TitleMarks
}

export interface UnitProgress {
  number: number
  positionSec: number
  durationSec: number | null
  finished: boolean
}

export interface ContinueItem {
  titleId: number
  anilistId: number
  kind: MediaKind
  titleRomaji: string | null
  titleEnglish: string | null
  titleNative: string | null
  coverUrl: string | null
  format: string | null
  number: number
  positionSec: number
  durationSec: number | null
  updatedAt: string
}

// ===== Preview =====

export interface PreviewFile {
  name: string
  sizeBytes: number
  matched: boolean
  /** الرقم بعد تطبيق الإزاحة */
  number: number | null
  numberTo: number | null
}

export interface PreviewResult {
  folderPath: string
  folderExists: boolean
  totalVideos: number
  matchedCount: number
  unmatchedCount: number
  suggestedPattern: string | null
  autoDetected: boolean
  patternError: string | null
  movieMode: boolean
  duplicates: number[]
  files: PreviewFile[]
  truncated: boolean
}

export interface PreviewInput {
  folderPath: string
  kind?: MediaKind
  /** غير موجود = اكتشاف تلقائي؛ فارغ = وحدة واحدة (فيلم/فصل مفرد) */
  pattern?: string
  numberOffset?: number
}

// ===== Player =====

export interface PlayerTrack {
  id: number
  title: string | null
  lang: string | null
  codec: string | null
  external: boolean
  selected: boolean
}

export interface PlayerEpisodeRef {
  number: number
  status: EpisodeStatus
  finished: boolean
  positionSec: number
  durationSec: number | null
}

export type PlayerStatus = 'starting' | 'loading' | 'playing' | 'paused' | 'ended' | 'error'
export type PlayerErrorCode = 'mpv-missing' | 'mpv-failed' | 'load-failed'

export interface PlayerState {
  seq: number
  active: boolean
  status: PlayerStatus
  titleId: number | null
  kind: MediaKind
  titleName: string
  number: number | null
  fileName: string | null
  position: number
  duration: number | null
  paused: boolean
  volume: number
  muted: boolean
  /** سرعة التشغيل (0.25–4) */
  speed: number
  /** تأخير الصوت بالثواني */
  audioDelay: number
  /** تأخير الترجمة بالثواني */
  subDelay: number
  audioTracks: PlayerTrack[]
  subTracks: PlayerTrack[]
  episodes: PlayerEpisodeRef[]
  nextNumber: number | null
  prevNumber: number | null
  autoNext: boolean
  autoSkipIntro: boolean
  marks: TitleMarks
  fullscreen: boolean
  error: string | null
  errorCode: PlayerErrorCode | null
  resumedFrom: number | null
}

export type PlayerCommand =
  | { type: 'toggle-pause' }
  | { type: 'seek'; position: number }
  | { type: 'seek-by'; delta: number }
  | { type: 'set-volume'; volume: number }
  | { type: 'toggle-mute' }
  | { type: 'set-audio'; id: number }
  | { type: 'set-sub'; id: number | null }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'play-episode'; number: number }
  | { type: 'replay' }
  | { type: 'set-auto-next'; enabled: boolean }
  | { type: 'set-auto-skip-intro'; enabled: boolean }
  | { type: 'set-marks'; introStart: number | null; introEnd: number | null }
  | { type: 'set-speed'; speed: number }
  | { type: 'set-audio-delay'; delay: number }
  | { type: 'set-sub-delay'; delay: number }

export type PlayerWindowAction = 'minimize' | 'close' | 'toggle-fullscreen'

export interface MpvStatus {
  path: string | null
  source: 'setting' | 'env' | 'bundled' | 'path' | null
}

// ===== Reader (المانجا) =====

export interface ReaderChapterRef {
  number: number
  status: EpisodeStatus
  finished: boolean
  /** آخر صفحة محفوظة (0-based) أو 0 إن لم يبدأ */
  page: number
  /** إجمالي الصفحات إن كان معروفاً من تقدم محفوظ */
  pageCount: number | null
  current: boolean
}

export type ReaderStatus = 'starting' | 'loading' | 'ready' | 'error'
export type ReaderErrorCode = 'cbr-unsupported' | 'no-images' | 'archive-failed' | 'folder-failed' | 'no-file'

export interface ReaderState {
  seq: number
  active: boolean
  status: ReaderStatus
  sessionId: string
  titleId: number | null
  kind: MediaKind
  titleName: string
  number: number | null
  chapterName: string | null
  page: number
  pageCount: number
  double: boolean
  direction: 'rtl' | 'ltr'
  chapters: ReaderChapterRef[]
  nextChapter: number | null
  prevChapter: number | null
  atEnd: boolean
  finished: boolean
  error: string | null
  errorCode: ReaderErrorCode | null
}

export type ReaderCommand =
  | { type: 'next-page' }
  | { type: 'prev-page' }
  | { type: 'go-to-page'; page: number }
  | { type: 'next-chapter' }
  | { type: 'prev-chapter' }
  | { type: 'play-chapter'; number: number }
  | { type: 'set-double'; double: boolean }
  | { type: 'set-direction'; direction: 'rtl' | 'ltr' }

export type ReaderWindowAction = 'minimize' | 'close' | 'toggle-fullscreen'

// ===== Maintenance =====

export interface RefreshResult {
  total: number
  updated: number
  failed: number
}

export interface BackupCounts {
  titles: number
  sources: number
  files: number
  progress: number
}

export interface BackupExportResult {
  saved: boolean
  path?: string
  counts?: BackupCounts
}

export interface BackupImportResult {
  imported: boolean
  counts?: BackupCounts
  error?: string
  /** مسار النسخة الاحتياطية التلقائية للمكتبة السابقة قبل الاستبدال */
  safetyBackupPath?: string
}

// ===== IPC API =====

export interface Api {
  getAppInfo(): Promise<AppInfo>
  getStats(): Promise<LibraryStats>
  getSetting(key: string): Promise<string | null>
  setSetting(key: string, value: string): Promise<void>

  searchMedia(query: string, kind: MediaKind): Promise<SearchResult[]>
  getMediaDetails(anilistId: number, kind: MediaKind): Promise<MediaDetails>

  pickFolder(): Promise<string | null>
  previewSource(input: PreviewInput): Promise<PreviewResult>

  addTitle(input: { anilistId: number; kind: MediaKind; source: SourceInput }): Promise<{ titleId: number }>
  addSource(titleId: number, source: SourceInput): Promise<{ sourceId: number }>
  updateSource(
    sourceId: number,
    patch: Pick<SourceInput, 'pattern' | 'firstExpected' | 'lastExpected' | 'numberOffset'>,
  ): Promise<void>
  removeSource(sourceId: number): Promise<void>
  removeTitle(titleId: number): Promise<void>
  rescan(titleId: number | null): Promise<void>

  listLibrary(): Promise<TitleSummary[]>
  getTitle(titleId: number): Promise<TitleDetail | null>

  startPlayer(titleId: number, number: number): Promise<void>
  getPlayerState(): Promise<PlayerState | null>
  onPlayerEvent(callback: (state: PlayerState) => void): () => void
  sendPlayerCommand(command: PlayerCommand): void
  playerWindowAction(action: PlayerWindowAction): void
  getMpvStatus(): Promise<MpvStatus>

  setProgress(titleId: number, number: number, watched: boolean): Promise<void>
  getContinueWatching(): Promise<ContinueItem[]>
  onDataChanged(callback: () => void): () => void

  startReader(titleId: number, number: number): Promise<void>
  getReaderState(): Promise<ReaderState | null>
  onReaderEvent(callback: (state: ReaderState) => void): () => void
  sendReaderCommand(command: ReaderCommand): void
  readerWindowAction(action: ReaderWindowAction): void

  refreshMetadata(): Promise<RefreshResult>
  exportBackup(): Promise<BackupExportResult>
  importBackup(): Promise<BackupImportResult>
}
