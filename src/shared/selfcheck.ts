import assert from 'node:assert/strict'
import { computeAvailability } from './availability.ts'
import { filterAndSortTitles } from './libraryFilter.ts'
import { autoDetectPattern, compilePattern, parseEpisodeFromStem, stripExtension } from './pattern.ts'
import type { TitleSummary } from './types.ts'

let passed = 0
function check(name: string, fn: () => void): void {
  try {
    fn()
    passed += 1
  } catch (error) {
    console.error(`✗ ${name}`)
    throw error
  }
}

function parse(fileName: string, pattern: string) {
  return parseEpisodeFromStem(stripExtension(fileName), compilePattern(pattern))
}

// ===== محرك الأنماط =====

check('كشف EP في أسماء Witanime', () => {
  assert.equal(
    autoDetectPattern([
      '[Witanime.com] 86 EP 01 FHD.mp4',
      '[Witanime.com] 86 EP 02 FHD.mp4',
      '[Witanime.com] 86 EP 11 END FHD.mp4',
    ]),
    '[Witanime.com] 86 EP {n}',
  )
})

check('كشف EP مع اختلاف البادئة (K8G)', () => {
  assert.equal(
    autoDetectPattern(['[Witanime.com] K8G EP 01 FHD.mp4', 'Witanime.com  K8G EP 08 FHD.mp4']),
    'EP {n}',
  )
})

check('النمط الأدق لا يخلط بين KNH وKNH2S', () => {
  const pattern = autoDetectPattern([
    '[Witanime.com] KNH EP 05 FHD.mp4',
    '[Witanime.com] KNH EP 06 FHD.mp4',
  ])
  assert.equal(pattern, '[Witanime.com] KNH EP {n}')
  assert.equal(parse('[Witanime.com] KNH2S EP 01 FHD.mp4', pattern!), null)
})

check('مجلد مختلط (Stock): EP {n} أفضل من {n} المجرد رغم أن {n} يطابق أكثر', () => {
  const pattern = autoDetectPattern([
    '[Witanime.com] KNH EP 05 FHD.mp4',
    '[Witanime.com] KNH2S EP 01 FHD.mp4',
    '[Witanime.com] SXF EP 01 FHD.mp4',
    '0649_10_FHD.mp4',
    '9839_04_FHD.mp4',
  ])
  assert.equal(pattern, 'EP {n}')
})

check('ملف واحد بلا رقم = وضع الأفلام', () => {
  assert.equal(autoDetectPattern(['[Witanime.com] JK0 BD-FHD.mp4']), '')
})

check('ملفات مرقمة بسيطة', () => {
  assert.equal(autoDetectPattern(['01.mp4', '02.mp4', '03.mp4']), '{n}')
  assert.deepEqual(parse('01.mp4', '{n}'), { number: 1, numberTo: 1 })
  assert.equal(parse('[Witanime.com] JK0 BD-FHD.mp4', '{n}'), null) // حدود الكلمة تمنع التقاط 0 داخل JK0
})

check('حلقة أخيرة END ولاحقة _1', () => {
  assert.deepEqual(parse('[Witanime.com] 86 EP 11 END FHD.mp4', 'EP {n}'), { number: 11, numberTo: 11 })
  assert.deepEqual(parse('[Witanime.com] SLS2AFTS EP 06 FHD_1.mp4', 'EP {n}'), { number: 6, numberTo: 6 })
})

check('نطاق حلقات 01-02 ولا يلتقط 2nd أو 1080p', () => {
  assert.deepEqual(parse('[G] Show EP 01-02 FHD.mkv', 'EP {n}'), { number: 1, numberTo: 2 })
  assert.deepEqual(parse('[G] Show EP 01 - 2nd Season FHD.mkv', 'EP {n}'), { number: 1, numberTo: 1 })
  assert.deepEqual(parse('Show EP 05 - 1080p.mkv', 'EP {n}'), { number: 5, numberTo: 5 })
})

check('حدود الكلمة: ep {n} لا تطابق prep 05', () => {
  assert.equal(parse('[G] prep 05.mkv', 'ep {n}'), null)
})

check('نمط حرفي بلا {n} (فيلم JK0)', () => {
  const compiled = compilePattern('JK0')
  assert.equal(compiled.hasNumber, false)
  assert.ok(compiled.regex!.test('[Witanime.com] JK0 BD-FHD'))
  assert.equal(compiled.regex!.test('[Witanime.com] JK EP 01 BD-FHD'), false)
})

check('نمط فارغ = وضع الأفلام', () => {
  const compiled = compilePattern('')
  assert.equal(compiled.movieMode, true)
  assert.equal(compiled.error, null)
})

check('رموز خاطئة', () => {
  assert.match(compilePattern('EP {x}').error ?? '', /رمز غير معروف/)
  assert.match(compilePattern('{n} {n}').error ?? '', /لا يمكن تكراره/)
})

check('أرقام عشرية', () => {
  assert.deepEqual(parse('Show EP 12.5 FHD.mkv', 'EP {n}'), { number: 12.5, numberTo: 12.5 })
})

check('نمط خاص للملفات غير المسمّاة في Stock', () => {
  assert.deepEqual(parse('0649_10_FHD.mp4', '0649_{n}_FHD'), { number: 10, numberTo: 10 })
})

// ===== حساب التوفر =====

check('أنمي مكتمل 24 حلقة من مصدرين', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'FINISHED',
    totalUnits: 24,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 1, lastExpected: null }],
    files: [
      { numberFrom: 1, numberTo: 4 },
      ...Array.from({ length: 20 }, (_, i) => ({ numberFrom: i + 5, numberTo: i + 5 })),
    ],
  })
  assert.equal(r.counts.available, 24)
  assert.equal(r.counts.missing, 0)
  assert.equal(r.episodes.length, 24)
})

check('JJK S2: 3 ملفات (3-5) من 23', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'FINISHED',
    totalUnits: 23,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 1, lastExpected: null }],
    files: [
      { numberFrom: 3, numberTo: 3 },
      { numberFrom: 4, numberTo: 4 },
      { numberFrom: 5, numberTo: 5 },
    ],
  })
  assert.equal(r.counts.available, 3)
  assert.equal(r.counts.missing, 20)
  assert.equal(r.counts.upcoming, 0)
  assert.deepEqual(
    r.episodes.filter((e) => e.status === 'missing').map((e) => e.number),
    [1, 2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
  )
})

check('KNH2S: ناقص الحلقة 8 فقط', () => {
  const files = Array.from({ length: 23 }, (_, i) => (i < 7 ? i + 1 : i + 2)).map((n) => ({
    numberFrom: n,
    numberTo: n,
  }))
  const r = computeAvailability({
    kind: 'anime',
    status: 'FINISHED',
    totalUnits: 24,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 1, lastExpected: null }],
    files,
  })
  assert.equal(r.counts.available, 23)
  assert.equal(r.counts.missing, 1)
  assert.equal(r.episodes.find((e) => e.status === 'missing')?.number, 8)
})

check('أنمي يُبث: المتاح ناقص والمستقبلي "لم يُبث"', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'RELEASING',
    totalUnits: 24,
    nextAiringEpisode: { episode: 8, airingAt: 1 },
    sources: [{ firstExpected: 1, lastExpected: null }],
    files: [{ numberFrom: 1, numberTo: 5 }],
  })
  assert.equal(r.counts.available, 5)
  assert.equal(r.counts.missing, 2)
  assert.equal(r.counts.upcoming, 17)
  assert.equal(r.episodes.find((e) => e.number === 8)?.status, 'upcoming')
})

check('عدد كلي غير معروف: لا نواقص وهمية بعد آخر ملف', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'FINISHED',
    totalUnits: null,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 1, lastExpected: null }],
    files: [
      { numberFrom: 1, numberTo: 1 },
      { numberFrom: 3, numberTo: 3 },
    ],
  })
  assert.deepEqual(
    r.episodes.map((e) => [e.number, e.status]),
    [
      [1, 'available'],
      [2, 'missing'],
      [3, 'available'],
    ],
  )
})

check('تجاوز المستخدم للنهاية', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'FINISHED',
    totalUnits: 24,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 1, lastExpected: 12 }],
    files: [{ numberFrom: 1, numberTo: 9 }],
  })
  assert.equal(r.episodes.length, 12)
  assert.equal(r.counts.missing, 3)
})

check('أول حلقة متوقعة = 5', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'FINISHED',
    totalUnits: 8,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 5, lastExpected: null }],
    files: [{ numberFrom: 5, numberTo: 8 }],
  })
  assert.deepEqual(
    r.episodes.map((e) => e.number),
    [5, 6, 7, 8],
  )
  assert.equal(r.counts.missing, 0)
})

check('حلقة خاصة 0 وكسرية في الإضافات', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'FINISHED',
    totalUnits: 12,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 1, lastExpected: null }],
    files: [
      { numberFrom: 0, numberTo: 0 },
      { numberFrom: 1, numberTo: 12 },
      { numberFrom: 12.5, numberTo: 12.5 },
    ],
  })
  assert.deepEqual(r.extras, [0, 12.5])
  assert.equal(r.counts.available, 12)
})

check('فيلم: ملف واحد = الحلقة 1', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'FINISHED',
    totalUnits: 1,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 1, lastExpected: null }],
    files: [{ numberFrom: 1, numberTo: 1 }],
  })
  assert.deepEqual(r.episodes, [{ number: 1, status: 'available' }])
  assert.equal(r.extras.length, 0)
})

check('مانجا: فصول ناقصة', () => {
  const r = computeAvailability({
    kind: 'manga',
    status: 'FINISHED',
    totalUnits: 10,
    nextAiringEpisode: null,
    sources: [{ firstExpected: 1, lastExpected: null }],
    files: [
      { numberFrom: 1, numberTo: 3 },
      { numberFrom: 5, numberTo: 5 },
    ],
  })
  assert.equal(r.counts.available, 4)
  assert.equal(r.counts.missing, 6)
})

check('لم يُطرح بعد', () => {
  const r = computeAvailability({
    kind: 'anime',
    status: 'NOT_YET_RELEASED',
    totalUnits: 12,
    nextAiringEpisode: null,
    sources: [],
    files: [],
  })
  assert.equal(r.episodes.length, 12)
  assert.equal(r.counts.upcoming, 12)
  assert.equal(r.counts.missing, 0)
})

// ===== اكتشاف أنماط المانجا =====

check('اكتشاف نمط المانجا Ch مع بادئة مشتركة', () => {
  assert.equal(autoDetectPattern(['Demo Manga Ch 01.cbz', 'Demo Manga Ch 02.cbz'], 'manga'), 'Demo Manga Ch {n}')
})

check('اكتشاف Chapter و Ch. و c{n} للمانجا', () => {
  assert.equal(autoDetectPattern(['Chapter 01.zip', 'Chapter 02.zip'], 'manga'), 'Chapter {n}')
  assert.equal(autoDetectPattern(['Ch. 01.cbz', 'Ch. 02.cbz'], 'manga'), 'Ch. {n}')
  assert.equal(autoDetectPattern(['c001.cbz', 'c002.cbz'], 'manga'), 'c{n}')
})

check('أنماط المانجا لا تكسر أنماط الأنمي', () => {
  assert.equal(autoDetectPattern(['EP 01.mp4', 'EP 02.mp4'], 'anime'), 'EP {n}')
  assert.equal(autoDetectPattern(['Demo Manga Ch 01.cbz', 'Demo Manga Ch 02.cbz'], 'anime'), '{n}')
  assert.equal(autoDetectPattern(['Demo Show - 01.mkv', 'Demo Show - 02.mkv'], 'manga'), ' - {n}')
})

check('قراءة رقم الفصل من مجلدات الصور وأنماط المانجا', () => {
  assert.deepEqual(parseEpisodeFromStem('Demo Manga Ch 02', compilePattern('Demo Manga Ch {n}')), { number: 2, numberTo: 2 })
  assert.deepEqual(parseEpisodeFromStem('c012', compilePattern('c{n}')), { number: 12, numberTo: 12 })
  assert.equal(parseEpisodeFromStem('Demo Manga Chapter 02', compilePattern('Ch {n}')), null) // Ch داخل Chapter لا يطابق
  assert.deepEqual(parseEpisodeFromStem('Demo Manga Chapter 02', compilePattern('Chapter {n}')), { number: 2, numberTo: 2 })
})

// ===== تصفية وفرز المكتبة =====

function sampleTitle(overrides: Partial<TitleSummary>): TitleSummary {
  return {
    id: 1,
    anilistId: 1,
    kind: 'anime',
    titleRomaji: null,
    titleEnglish: null,
    titleNative: null,
    coverUrl: null,
    format: 'TV',
    status: 'FINISHED',
    year: 2020,
    totalUnits: 12,
    score: 80,
    sourceCount: 1,
    fileCount: 12,
    available: 12,
    missing: 0,
    upcoming: 0,
    extras: 0,
    seriesCount: 1,
    ...overrides,
  }
}

check('تصفية المكتبة: النوع والبحث بالعناوين الثلاثة', () => {
  const items = [
    sampleTitle({ id: 1, kind: 'anime', titleEnglish: 'Jujutsu Kaisen', titleRomaji: 'Jujutsu Kaisen', titleNative: '呪術廻戦' }),
    sampleTitle({ id: 2, kind: 'manga', titleEnglish: 'Berserk', titleNative: 'ベルセルク' }),
    sampleTitle({ id: 3, kind: 'anime', titleRomaji: 'Kimetsu no Yaiba', titleNative: '鬼滅の刃' }),
  ]
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'all', 'added').map((i) => i.id), [1, 3])
  assert.deepEqual(filterAndSortTitles(items, 'anime', 'kaisen', 'all', 'added').map((i) => i.id), [1])
  assert.deepEqual(filterAndSortTitles(items, 'anime', '鬼滅', 'all', 'added').map((i) => i.id), [3])
  assert.deepEqual(filterAndSortTitles(items, 'manga', 'ベルセルク', 'all', 'added').map((i) => i.id), [2])
})

check('تصفية المكتبة: ناقص / قريباً / مكتمل / بدون مجلد', () => {
  const items = [
    sampleTitle({ id: 1, missing: 2 }),
    sampleTitle({ id: 2, upcoming: 3 }),
    sampleTitle({ id: 3, available: 12, missing: 0, upcoming: 0 }),
    sampleTitle({ id: 4, sourceCount: 0, available: 0, missing: 0, upcoming: 0 }),
  ]
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'missing', 'added').map((i) => i.id), [1])
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'upcoming', 'added').map((i) => i.id), [2])
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'complete', 'added').map((i) => i.id), [3])
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'unlinked', 'added').map((i) => i.id), [4])
})

check('فرز المكتبة: الاسم / التقييم / السنة / نسبة التقدم', () => {
  const items = [
    sampleTitle({ id: 1, titleEnglish: 'Zeta', score: 70, year: 2019, available: 3, missing: 9 }),
    sampleTitle({ id: 2, titleEnglish: 'Alpha', score: null, year: 2024, available: 12 }),
    sampleTitle({ id: 3, titleEnglish: 'Beta', score: 90, year: 2021, available: 6, missing: 6 }),
  ]
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'all', 'title').map((i) => i.id), [2, 3, 1])
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'all', 'score').map((i) => i.id), [3, 1, 2])
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'all', 'year').map((i) => i.id), [2, 3, 1])
  assert.deepEqual(filterAndSortTitles(items, 'anime', '', 'all', 'progress').map((i) => i.id), [2, 3, 1])
  // لا يعدّل المصفوفة الأصلية
  assert.deepEqual(items.map((i) => i.id), [1, 2, 3])
})

console.log(`✓ self-check: ${passed} حالة ناجحة`)
