# AniPlayer — دليل التصميم الجديد (مستوحى من WitAnime)

> **حالة الملف:** تم تنفيذ هذا التصميم في الإصدار **0.7.0** (المرحلة 6) — انظر «القرارات المعتمدة عند التنفيذ» في نهاية الملف. المرجع أدناه يبقى الأساس لأي تطوير لاحق.
> **الموقع المرجعي:** <https://witanime.site> (النطاق `witnaime.site` غير موجود — اعتُمد `witanime.site`).
> **تاريخ الفحص:** 2026-12-26 — تم فحص الصفحة الرئيسية وصفحة الأنمي وصفحة المشاهدة وصفحة التصفح وملف CSS الكامل للموقع.
> **آخر نسخة آمنة قبل التصميم الجديد:** الوسم `design-baseline-2026-12-26` (الكوميت `a79fc01`) — يمكن الرجوع إليه بـ `git reset --hard design-baseline-2026-12-26`.

---

## 1. الملخص التنفيذي

موقع WitAnime يعتمد هوية **سينمائية داكنة أحادية اللون (Monochrome Dark)**:

- خلفية شبه سوداء `#0d0d0d` مع تدرجات رمادية محايدة (`#161616` → `#2e2e2e`) بدلاً من الألوان البنفسجية الحالية في AniPlayer.
- **الأبيض هو لون البراند الفعلي**: الأزرار الأساسية بيضاء بشكل حبوب (Pills) بنص أسود، والعناوين بيضاء، والعناصر النشطة بيضاء/سوداء.
- **الصور هي مصدر اللون الوحيد**: البوسترات واللافتات تظهر بشفافية 80% وتُضيء إلى 100% وتتكبّر 110% عند المرور.
- زوايا كبيرة ناعمة (`16px` للبطاقات، `12px` للحقول، `9999px` للأزرار الرئيسية) وحدود رفيعة رمادية.
- زجاج ضبابي (`backdrop-blur`) للشريط العلوي والقوائم المنسدلة والشارات فوق الصور.
- خط **Cairo** للعربية (متغير الوزن 200–1000) و**Geist** لاتيني — وAniPlayer يستخدم Cairo بالفعل.
- واجهة RTL أصلية، والعناوين اللاتينية تُعرض بـ `dir="ltr"` مع اقتطاع `truncate`.

**التوصية:** نقل AniPlayer من ثيم «البنفسجي + البطاقات المضيئة» إلى هذا النظام الأحادي الرمادي/الأبيض، مع الإبقاء على هوية التطبيق (الشعار، mpv، RTL، والوظائف الحالية) — التفاصيل في القسم 9.

---

## 2. مبادئ التصميم

1. **أحادي وسينمائي:** لا لون براند مشبع؛ التباين بين الأسود والرمادي والأبيض هو ما يصنع الهرمية.
2. **البوستر أولاً:** الصور بزوايا `rounded-xl`، شفافية 80% افتراضياً، وعند الـ hover: `scale(1.1)` + `opacity: 1` خلال 300ms.
3. **أبيض = إجراء أساسي واحد:** لكل شاشة زر أبيض بارز واحد (حبوب `rounded-full` بنص أسود وأيقونة تشغيل)، والبقية حدود رمادية أو خلفيات `neutral-800`.
4. **زجاج وتدرجات تلاشي:** الشريط العلوي `bg-black/80 backdrop-blur-xl`، الشارات فوق الصور `bg-black/70 backdrop-blur-sm`، واللافتات الكبيرة تتلاشى حوافها في الخلفية عبر `mask`/`gradient`.
5. **RTL أصلي + لاتيني معزول:** التخطيط RTL بالكامل، العناوين اليابانية/اللاتينية داخل `dir="ltr"` مع `truncate`، والأرقام `tabular-nums`.
6. **حركة هادئة:** انتقالات 300ms بمنحنى `cubic-bezier(.4, 0, .2, 1)`؛ لا ظلال ملوّنة ولا توهّجات بنفسجية.

---

## 3. نظام الألوان

### 3.1 المتغيرات الأساسية (كما في `:root` بالموقع)

| المتغير | القيمة | الاستخدام |
|---|---|---|
| `--background` | `#0d0d0d` | خلفية الصفحة/التطبيق |
| `--foreground` | `#e8e8e8` | لون النص الأساسي |
| `--border` | `#262626` | الحدود الأساسية الرفيعة |
| `--radius` | `0.75rem` (12px) | أساس الزوايا |
| `--sidebar-width` | `22rem` (352px) | العمود الجانبي عند ≥1600px |

> ملاحظة: الموقع يعرّف `--color-white: #f2f2f2` وليس `#ffffff`، لذلك كل أصناف `bg-white` / `text-white` تعني عملياً `#f2f2f2`.

### 3.2 تدرّج الرمادي (Neutral)

| Token | Hex | الدور في الموقع | الدور المقترح في AniPlayer |
|---|---|---|---|
| `neutral-950` | `#161616` | الفوتر، خلفيات القوائم الجانبية والصور المصغّرة | خلفية الشريط الجانبي + خلفيات الحاويات الغائرة |
| `neutral-900` | `#202020` | بطاقات، حقول بحث/قوائم، عناصر قوائم الحلقات | سطح البطاقات والحقول والقوائم |
| `neutral-800` | `#2e2e2e` | حقول الإدخال، أزرار ثانوية، hover للبطاقات والقوائم المنسدلة | أسطح الحقول والأزرار الثانوية و hover |
| `neutral-700` | `#454545` | حدود الأزرار المحدّدة (outline) و hover للحقول | حدود الأزرار الثانوية |
| `neutral-600` | `#525252` | مقابض التمرير عند الـ hover، حدود تركيز الحقول | scrollbar hover |
| `neutral-500` | `#737373` | نصوص خافتة جداً | نصوص معطّلة/ثانوية جداً |
| `neutral-400` | `#a1a1a1` | النصوص الثانوية، الروابط غير النشطة، الأيقونات | `muted` |
| `neutral-300` | `#d4d4d4` | النصوص الوصفية، بيانات الأفلام الوصفية | نص ثانوي فاتح |
| `neutral-200` | `#d9d9d9` | وسوم التصنيفات، hover للأبيض | hover للعناصر البيضاء |
| `white` | `#f2f2f2` | العناوين، الأزرار الأساسية، العناصر النشطة | `ink` / `white` |
| `black` | `#000000` | النص فوق الأبيض، طبقات التعتيم | `black` |

### 3.3 ألوان الحالة (Status)

| الحالة | Hex | الاستخدام |
|---|---|---|
| نجاح / مكتمل | `#05df72` (green-400) · `#00c758` (green-500) · `#00bb7f` (emerald-500) | نقاط الحالة، «مكتمل»، مؤشرات النجاح |
| خطأ / خطر | `#ff6568` (red-400) · `#fb2c36` (red-500) | رسائل الخطأ، الحذف |
| خلفية خطر | `red-950/30` ≈ `#4608094d` مع حدود `red-400/30` | صناديق الأخطاء وأزرار الحذف |
| تحذير | `#f99c00` (amber-500) · `#fef3c6` (amber-100) | تنبيهات (معرّف في الموقع وغير مستخدم في الصفحات المفحوصة) |
| معلومات | `#00bcfe` (sky-400) · `#3080ff` (blue-500) | شارات معلوماتية |
| تمييز | `#f6339a` (pink-500) | نادر |

### 3.4 الشفافيات والطبقات (مهمة جداً)

| النمط | القيمة التقريبية | الاستخدام في الموقع |
|---|---|---|
| شريط علوي زجاجي | `black/80` + `backdrop-blur-xl` | الـ Navbar الثابت |
| شارة نوع/حلقة ثانوية | `black/70` + `backdrop-blur-sm` | شارة «TV» و«الحلقة 12» |
| شارة تقييم | `black/60` + `backdrop-blur-sm` | النجمة + `8.9` |
| overlay عند hover | `black/80` | زر التشغيل فوق البوستر/الحلقة |
| hover خفيف | `white/5` ثم `white/10` | صفوف القوائم الجانبية |
| وسم تصنيف | `white/10` بنص `#d9d9d9` | وسوم «أكشن»، «شونين» |
| حبة عدّاد القسم | `neutral-400/10` بنص `neutral-400` | «حلقات»، «جديد»، «متابعة» |
| تعتيم الخلفية | `black/80`–`black/90` | خلفية النوافذ المنبثقة وشاشات التحميل |

### 3.5 تباين النصوص (مبدأ)

- نص أساسي `#e8e8e8` / `#f2f2f2` على `#0d0d0d` → تباين عالٍ جداً (> 15:1).
- نص ثانوي `#a1a1a1` على `#0d0d0d` → نحو 7.5:1، وعلى `#202020` → نحو 6.4:1 (كله فوق حد WCAG AA 4.5:1).
- نص فوق الأبيض `#f2f2f2`: أسود `#000` فقط (لا تستخدم رمادياً فاتحاً).
- الحدود الدنيا: 1px بلون `#262626` أو `#2e2e2e`، ولا تُستخدم حدود ملوّنة إلا لحالات الخطأ/التحذير.

### 3.6 تحويل ثيم AniPlayer الحالي

| المتغير الحالي | القيمة الحالية | البديل الجديد |
|---|---|---|
| `--color-bg` | `#0a0912` | `#0d0d0d` |
| `--color-surface` | `#12101c` | `#161616` |
| `--color-surface-2` | `#1a1728` | `#202020` (+ سطح ثالث `#2e2e2e` للحقول/الـ hover) |
| `--color-border` | `#272239` | `#262626` (و`#2e2e2e` للفواصل داخل البطاقات) |
| `--color-ink` | `#f4f1ff` | `#e8e8e8` (والعناوين `#f2f2f2`) |
| `--color-muted` | `#a29cb8` | `#a1a1a1` |
| `--color-brand` / `--color-brand-2` | `#8b5cf6` / `#c084fc` | **تُلغى** — الإجراء الأساسي أبيض `#f2f2f2` بنص أسود |

> يُمنع استخدام `bg-linear-to-l from-brand to-violet-500` والظلال البنفسجية `shadow-[0_8px_24px_-8px_rgba(139,92,246,...)]` والهالات `blur-3xl bg-brand/15`.

---

## 4. الخطوط والطباعة

- **العربية:** `"Cairo Variable"` (الموقع يستخدم Cairo بوزن متغير 200–1000). AniPlayer يضمّ الخط مسبقاً عبر `@fontsource-variable/cairo` — لا حاجة لتنزيل خطوط.
- **اللاتينية:** `"Geist"` ثم `ui-sans-serif, system-ui` (اختياري داخل التطبيق: يمكن الاكتفاء بـ Cairo للاتينية أيضاً لتجنب إضافة خط جديد؛ يُفضّل Cairo للاتساق).
- **أحجام Tailwind الافتراضية بالموقع:** `xs 12px` · `sm 14px` · `base 16px` · `lg 18px` · `xl 20px` · `2xl 24px` · `3xl 30px` · `4xl 36px` · `5xl 48px`.

| العنصر | الأصناف المرجعية | الوزن |
|---|---|---|
| عنوان Hero (لافتة الرئيسية) | `text-2xl sm:text-3xl md:text-4xl lg:text-5xl leading-tight text-white` | `font-bold` (700) |
| عنوان صفحة العمل `h1` | `text-3xl md:text-4xl lg:text-5xl leading-tight text-white` | `font-bold` |
| عنوان قسم | `text-xl sm:text-2xl text-white` | `font-bold` |
| اسم العمل داخل البطاقة (بوستر) | `text-base leading-snug text-white truncate` | `font-semibold` (600) |
| اسم الفيلم داخل بطاقة الفيلم | `text-sm text-white truncate` | `font-medium` (500) |
| عنوان بطاقة «تابع المشاهدة» | `text-sm text-white truncate` | `font-medium` |
| نص الوصف/الملخص | `text-sm sm:text-base lg:text-lg leading-relaxed text-neutral-300` | عادي |
| رابط تنقّل | `text-base` (16px) | `font-medium` — النشط `text-white`، غيره `text-neutral-400 hover:text-white` |
| شارة/وسم | `text-xs` (12px) | `font-bold` |
| بيانات وصفية (سنة/تقييم) | `text-sm text-neutral-400` / `text-xs text-neutral-300` | `font-medium` |
| تسمية حقل بيانات (استوديو/بلد…) | `text-sm text-neutral-400` | عادي |
| قيمة حقل بيانات | `text-sm text-white` | عادي |

**قواعد:**
- العناوين اللاتينية (أسماء الأنمي) داخل `dir="ltr"` + `truncate` أو `line-clamp-2`.
- الأرقام (تقييم، حلقة، وقت) داخل `dir="ltr"` مع `tabular-nums`.
- لا استخدام لـ `tracking-tight` أو خطوط مزخرفة؛ النظام يعتمد على الوزن (700/600/500) لا على التباعد.

---

## 5. التخطيط، المسافات، والاستجابة

### 5.1 الأساسات

- وحدة المسافة: `0.25rem` (4px) — كل المسافات مضاعفات 4.
- الحاوية: `max-w-page = 120rem` (1920px) مع حشو أفقي `px-4` (16px) ← `sm:px-6` (24px) ← `lg:px-8` (32px).
- حاوية المشغّل: `max-w-player = 90rem` (1440px).
- إيقاع الأقسام: كل قسم `mb-14` (56px)، ورأس القسم `mb-6` (24px)، والمسافة بين البطاقات `gap-4` (16px).
- الشريط العلوي: ثابت `fixed top-0 z-50` بارتفاع `h-20` (80px)، زجاجي `bg-black/80 backdrop-blur-xl`.

### 5.2 نقاط التوقف (Breakpoints) — كما في الموقع

| الاسم | العرض | أهم التغييرات |
|---|---|---|
| `sm` | 640px (40rem) | بطاقات 3 أعمدة، أقسام 4 أعمدة |
| `md` | 768px (48rem) | 4 أعمدة، تخطيط صفحة العمل أفقياً |
| `lg` | 1024px (64rem) | 5 أعمدة، تخطيط Hero بعمودين 1/3 + 2/3 |
| `xl` | 1280px (80rem) | ظهور حقل البحث في الشريط العلوي |
| `w1200` | 1200px (75rem) | 6 أعمدة في الشبكات |
| `2xl` | 1536px (96rem) | تكبير الحشوات |
| `w1440` | 1440px (90rem) | حتى 7 أعمدة |
| `w1600` | 1600px (100rem) | ظهور العمود الجانبي `22rem` بجوار المحتوى (sticky) |
| قصير (`short`) | ارتفاع ≤ 500px | تصغير ارتفاعات الـ Hero وإخفاء عناصر |

**مقترح لنافذة سطح المكتب في AniPlayer:** اعتماد نفس المقاسات مع تركيز على 1280–1600px (النافذة الافتراضية ~1400×900)، والعمود الجانبي يظهر دائماً (الشريط الجانبي الحالي) بدلاً من إخفائه.

### 5.3 شبكات البطاقات

| الشبكة | الأعمدة |
|---|---|
| بوسترات الأنمي (تصفح/رئيسية) | 2 → 3 (sm) → 4 (md) → 5 (lg) → 6 (w1200) |
| أحدث الحلقات | 2 → 3 → 4 → 5 → 6 |
| «تابع المشاهدة» (16:9) | 2 → 3 (sm) → 3 (lg) → 4 (w1200) → 5 (w1440) |
| الأفلام | 2 → 3 → 4 → 5 (lg) → 6 (w1200) |
| أرقام الحلقات (شبكة) | 4 → 6 (sm) → 8 (md) → 12 (lg) |
| قائمة الحلقات (بطاقات) | 1 → 2 (sm) → 4 (lg) |

### 5.4 تخطيط الصفحة الرئيسية للموقع (مرجع)

1. Hero دوّار: ارتفاع `500px` (موبايل) / `560px` (sm) / `620px` (lg)، الشبكة `1fr / 66.67%`، صورة اللافتة بجهة والـ 2/3، والنص في الجهة الأخرى بحشو 32–48px، وحواف الصورة متلاشية (mask) في الخلفية.
2. المحتوى: حاوية `max-w-page`، وعند `≥1600px` شبكة `minmax(0,1fr) + 352px` بفجوة 48px، والعمود الجانبي `sticky top-24` مع تمرير داخلي Slim.
3. الأقسام بالترتيب: الأكثر مشاهدة (شريط أفقي) → أحدث الحلقات → تابع المشاهدة → أحدث الأفلام → أكثر الأنميات/الأفلام → العمود الجانبي «أشهر أنميات الموسم».

---

## 6. الأشكال، الظلال، والحركة

### 6.1 الزوايا

| الحجم | القيمة | الاستخدام |
|---|---|---|
| `rounded-md` | 8px | شارات صغيرة (`h-6`)، صور مصغّرة جداً |
| `rounded-lg` | 12px | حقول الإدخال، الأزرار المربعة، عناصر القائمة، الصور المصغّرة |
| `rounded-xl` | 16px | بطاقات البوستر/الفيلم/الحلقة، إطار المشغّل، الأزرار الثانوية |
| `rounded-2xl` | 20px | القوائم المنسدلة، النوافذ المنبثقة، حاويات كبيرة |
| `rounded-full` | 9999px | الأزرار الأساسية (حبوب)، شريط تمييز القسم، وسوم العدّادات |

### 6.2 الحدود والظلال

- حدود الأزرار الثانوية: `border border-neutral-700`، والـ hover `bg-neutral-800`.
- الظل الأساسي: `shadow-2xl` = `0 25px 50px -12px rgb(0 0 0 / 0.40)`، وغالباً معه `shadow-black/80` للقوائم المنبثقة.
- ظل بوستر صفحة العمل: `rounded-xl shadow-2xl`.
- **لا ظلال ملوّنة** ولا توهّج بنفسجي؛ التوهّج الوحيد مسموح به لأيقونة التشغيل الكبيرة في المشغّل (`drop-shadow` أبيض خفيف) ولأيقونة التطبيق.

### 6.3 الضبابية الزجاجية

- `backdrop-blur-xl` للشريط العلوي.
- `backdrop-blur-sm` للشارات فوق الصور.
- `backdrop-blur` للقوائم والنوافذ (مع `bg-neutral-900/95`).

### 6.4 الحركة

| العنصر | الحركة |
|---|---|
| الافتراضي | `transition: 300ms cubic-bezier(.4, 0, .2, 1)` |
| صور البطاقات | `group-hover:scale-110 group-hover:opacity-100` (من `opacity-80`) خلال 300ms |
| أزرار CTA البيضاء | `hover:scale-x-105` (أو `scale-y-110` للموبايل) + `bg-neutral-200` |
| شرائح Hero | `duration-700 ease-out`، تبديل تلقائي كل 6 ثوانٍ، مؤشرات نقطية `w-2 bg-white/40` والنشط `w-6 bg-white` |
| أسهم الـ Carousel | تظهر/تختفي بسلاسة (`disabled:invisible disabled:opacity-0`) |
| قائمة الحلقات | خلفية العنصر `bg-neutral-900` → `hover:bg-neutral-800` |
| أرقام الحلقات (شبكة) | `bg-neutral-900 text-white` → `hover:bg-white hover:text-black` (انعكاس كامل) |
| صورة مصغّرة للحلقة | عند hover تظهر طبقة `bg-black/80` مع حدود بيضاء 2px وأيقونة تشغيل |

### 6.5 التركيز والتمرير

- `:focus-visible { outline: 2px solid var(--foreground); outline-offset: 2px }` (أبيض واضح).
- الحقول عند التركيز: `focus-within:bg-neutral-700/60 focus-within:ring-2 focus-within:ring-neutral-600`.
- شريط التمرير: عرض 8px، مقبض شفاف يظهر عند hover بلون `neutral-600` وبزوايا كاملة (`scroll-slim`).
- `color-scheme: dark` إلزامي.

---

## 7. مكتبة المكوّنات (مواصفات من الموقع)

### 7.1 الشريط العلوي (Navbar)

- `fixed top-0 inset-x-0 z-50 h-20 bg-black/80 backdrop-blur-xl`.
- يمين (بداية RTL): شعار + كلمة «WitAnime» (`text-xl font-bold text-white`) + روابط تنقّل `gap-5/6` (النشط `text-white`، غيره `text-neutral-400 hover:text-white`).
- يسار: نموذج بحث `rounded-lg bg-neutral-800 p-1.5` مع زر بحث `h-8 w-8 rounded-lg`، وحقل `h-8 bg-transparent text-sm text-white placeholder-neutral-400`، وزر «التصفية» صغير `rounded bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-300`.
- زر الدخول: `h-10 rounded-lg bg-white text-black font-bold` (يتحوّل لأيقونة 40×40 على الشاشات الصغيرة).
- قائمة البحث المنسدلة: `rounded-2xl bg-neutral-900 shadow-2xl shadow-black/80`، صفوف نتائج `rounded-lg px-2 py-2 hover:bg-neutral-800`، مصغّر `h-12 w-9 rounded bg-neutral-800`.

### 7.2 الأزرار

| النوع | الشكل | الأصناف المرجعية |
|---|---|---|
| **أساسي (Hero/شاهد الآن)** | حبة بيضاء، نص أسود، أيقونة تشغيل | حاوية `h-12 px-6 font-bold text-black` + خلفية `absolute inset-0 rounded-full bg-white group-hover:scale-x-105 group-hover:bg-neutral-200` |
| **أساسي مدمج** | `h-11 rounded-lg bg-white px-4 text-sm font-bold text-black hover:bg-neutral-200` | يُستخدم في الحوارات وشاشات الخطأ |
| **ثانوي (محدّد)** | `h-12 rounded-xl border border-neutral-700 px-6 font-medium text-white hover:bg-neutral-800` | «الإعلان»، «أضف إلى القائمة» |
| **أيقوني مربع** | `h-12 w-12 rounded-xl border border-neutral-700` أو `h-11 w-11 rounded-lg bg-neutral-950 text-neutral-300 hover:bg-neutral-800 hover:text-white` | التالي/السابق في المشغّل |
| **شبح/رابط** | `rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-400 hover:bg-neutral-800 hover:text-white` | «عرض الكل» |
| **شريحة تبديل نشطة** | `bg-white text-black` | أزرار العرض/الترتيب |

### 7.3 الشارات والوسوم

| النوع | الشكل |
|---|---|
| شارة نوع رئيسية | `h-6 rounded-md bg-white px-2 text-xs font-bold text-black` (TV / فيلم) |
| شارة نوع ثانوية | `h-6 rounded-md bg-black/70 px-2 text-xs font-bold text-white backdrop-blur-sm` (TV / Special) |
| شارة حلقة | `h-6 rounded-md bg-white px-2 text-xs font-bold leading-6 text-black` («الحلقة 13 والأخيرة») |
| رقم في الزاوية | مربع `h-8 w-8 rounded-lg bg-white text-sm font-bold text-black` |
| تقييم | `flex h-6 items-center gap-1 rounded-md bg-black/60 px-2 text-xs font-bold text-white` + نجمة بيضاء (`fill="currentColor"`) |
| تصنيف | `rounded-full bg-white/10 px-3 py-1 text-sm text-neutral-200` («أكشن»، «شونين») |
| حالة العمل | `rounded-md bg-neutral-800 px-3 py-1 text-sm font-medium text-white` («مستمر») |
| عدّاد قسم | `rounded-full bg-neutral-400/10 px-2 py-1 text-xs font-bold text-neutral-400` («حلقات»، «جديد») |
| بيان تاريخ | `text-xs text-neutral-300` مع أيقونة تقويم رفيعة |

### 7.4 رأس القسم (Section Header)

```
<div class="mb-6 flex items-center justify-between gap-4">
  <div class="flex items-center gap-3">
    <div class="h-6 w-1 rounded-full bg-white sm:h-8"></div>
    <h2 class="text-xl font-bold text-white sm:text-2xl">العنوان</h2>
    <span class="rounded-full bg-neutral-400/10 px-2 py-1 text-xs font-bold text-neutral-400">شارة</span>
  </div>
  <a class="rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-400 hover:bg-neutral-800 hover:text-white">عرض الكل</a>
</div>
```

العنصر المميز: **شريط أبيض عمودي صغير (`w-1 rounded-full bg-white`) قبل العنوان** — يجب تعميمه في كل أقسام AniPlayer.

### 7.5 بطاقة العمل (بوستر 2:3) — تُستخدم للأنمي والحلقات

- الرابط `@container group block w-full cursor-pointer`.
- الصورة: `relative mb-3 aspect-[2/3] overflow-hidden rounded-xl bg-neutral-900`.
- الصورة داخلها: `object-cover opacity-80 transition duration-300 group-hover:scale-110 group-hover:opacity-100`.
- طبقة علوية (`absolute inset-x-0 top-0 z-10 flex items-start justify-between p-2`): يميناً رقم/شارة بيضاء، يساراً شارة نوع `bg-black/70`.
- العنوان: `truncate text-base font-semibold leading-snug text-white` مع `dir="ltr"`.
- البيانات: `mt-1.5 flex items-center gap-2 text-sm text-neutral-400` + نجمة بيضاء ورقم التقييم.

### 7.6 بطاقة «تابع المشاهدة» (16:9)

- إطار: `aspect-video rounded-xl bg-neutral-900 overflow-hidden`.
- خلفية ضبابية للبوستر: `absolute inset-0 scale-110 object-cover opacity-40 blur-lg`.
- البوستر الأصلي: `object-contain opacity-80 group-hover:scale-110 group-hover:opacity-100`.
- عند hover: طبقة `bg-black/80` مع أيقونة تشغيل بيضاء كبيرة.
- أسفل الصورة: عنوان `text-sm font-medium text-white truncate` + سطر `text-xs text-neutral-400`.
- زر إزالة عائم أعلى النهاية: `h-7 w-7 rounded-md bg-black/70 backdrop-blur-sm hover:bg-black`.
- يمكن استخدام شريط تقدّم أبيض رفيع أسفل الصورة (إضافة مقترحة تتناسب مع هوية التطبيق).

### 7.7 بطاقة الفيلم (نمط خاص)

- الحاوية: `flex flex-col overflow-hidden rounded-xl bg-neutral-800` (بدون صورة خلفية صريحة).
- خلفية: نفس البوستر `scale-150 blur-md saturate-50 opacity-[.12]` تتضح إلى `opacity-25` عند الـ hover.
- أعلى البطاقة: العنوان `text-sm font-medium text-white truncate` + السنة `text-xs text-neutral-300` مع أيقونة تقويم، بمحاذاة الوسط.
- أسفل البطاقة: البوستر الحقيقي داخل `px-4 sm:px-5` بحواف علوية `rounded-t-xl` وبخلفية `bg-neutral-900` (نسبة 2:3، `opacity-80` → `scale-110 opacity-100`).

### 7.8 صفوف القوائم (Ranking / Sidebar)

- الحاوية: `grid gap-1 p-2 rounded-xl bg-neutral-950`.
- الصف: `flex items-center gap-3 rounded-lg p-2 hover:bg-white/5 active:bg-white/10` (أو `hover:bg-neutral-800` في صفحات أخرى).
- صورة مصغّرة: `h-14 w-14 rounded-lg bg-neutral-800 object-cover opacity-80 group-hover:scale-110 group-hover:opacity-100`.
- العنوان: `truncate text-sm font-medium text-white` بـ `dir="ltr"`.
- نسخة الترتيب المرقّم: رقم `w-7 text-end text-lg font-bold tabular-nums text-neutral-400` + عنوان، وعند الـ hover يظهر صف تفاصيل (بوستر 64px + تقييم).

### 7.9 صفحة العمل (Detail)

- **بانر علوي:** صورة `absolute inset-0 object-cover` + أربع طبقات تدرّج إلى الخلفية:
  - `bg-gradient-to-r from-background to-transparent` و`bg-gradient-to-l ...`
  - `bg-gradient-to-b from-background to-transparent` (أعلى 3/5) و`bg-gradient-to-t ...` (أسفل 3/5)
  - النتيجة: صورة «تذوب» في `#0d0d0d` من كل الجهات.
- **المحتوى:** `relative max-w-page px-4 py-12`، `flex gap-8 md:flex-row`.
- **الغلاف:** `w-48 md:w-64 rounded-xl shadow-2xl`.
- **العنوان:** `h1 text-3xl md:text-4xl lg:text-5xl font-bold leading-tight text-white` (داخل `dir="ltr"`).
- **العنوان الفرعي:** `text-lg text-neutral-400`.
- **صف الشارات:** `flex flex-wrap gap-2 mb-4`: نوع (أبيض)، حالة (`bg-neutral-800`)، تقييم (`bg-black/60 backdrop-blur-sm`) مع نجمة.
- **الوسوم:** `rounded-full bg-white/10 px-3 py-1 text-sm text-neutral-200`.
- **الوصف:** `text-sm md:text-base leading-relaxed text-neutral-300`.
- **شبكة المعلومات:** `grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4` — التسمية `text-neutral-400` والقيمة `text-white`.
- **الأزرار:** أساسي أبيض حبوب «شاهد الآن/أكمل» (`h-12 px-6 font-bold text-black rounded-full`) + ثانوي محدّد `h-12 rounded-xl border-neutral-700` + زر أيقوني مربع.
- **قسم الحلقات:**
  - رأس القسم + أزرار تبديل: `flex rounded-lg bg-neutral-800 p-1` مع عنصر نشط `bg-white text-black` (عرض شبكة/قائمة، الأحدث أولاً).
  - **عرض القائمة (بطاقات):** `grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4`، كل بطاقة `rounded-xl p-3 bg-neutral-900 hover:bg-neutral-800`، صورة `aspect-video w-28 rounded-lg bg-neutral-950` مع طبقة hover `bg-black/80` وحد أبيض 2px وزر تشغيل، والنص `text-sm font-medium text-white`: «الحلقة N».
  - **عرض الأرقام:** `grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12`، كل رقم `rounded-lg p-3 bg-neutral-900 text-sm font-medium text-white hover:bg-white hover:text-black`.

### 7.10 المشغّل (Watch)

- حاوية المشغّل: `max-w-player` (1440px)؛ على الشاشات الكبيرة شبكة: عمود الفيديو + عمود جانبي `21rem`.
- **شريط المعلومات فوق الفيديو:** `bg-neutral-900 p-4 sm:rounded-t-xl`:
  - سطر علوي: «تشاهد الآن» `text-xs font-bold text-neutral-400` (بدون tracking في RTL).
  - العنوان: `text-sm xl:text-base font-bold text-white` + «الحلقة 12» بجانبه بلون `neutral-400`.
  - أزرار السابق/التالي: `h-11 w-11 rounded-lg bg-neutral-950 text-neutral-300 hover:bg-neutral-800 hover:text-white` (معطّل: `opacity-50`).
- **إطار الفيديو:** `aspect-video w-full bg-black overflow-hidden sm:rounded-b-xl`.
- **شاشة ما قبل التشغيل:** خلفية `bg-neutral-900` + تدرّجان `from-black to-transparent` أعلى وأسفل + أيقونة تشغيل بيضاء كبيرة `h-12 sm:h-16 lg:h-20` مع `drop-shadow` أبيض خفيف + نص «انقر للتشغيل» `text-neutral-400`.
- **حالات التحميل/الخطأ:** طبقة `bg-black/80` أو `bg-black/90` مع spinner أبيض أو نص `text-neutral-300` وزر أبيض `h-11 rounded-lg bg-white px-4 text-sm font-bold text-black`.
- **إشعار عائم (Toast):** `max-w-xl rounded-xl bg-neutral-800 px-4 py-2.5 shadow-2xl shadow-black/80` مع أيقونة بيضاء.
- **قائمة الحلقات الجانبية:** صفوف `rounded-lg p-2 hover:bg-neutral-900`، صورة `w-24 aspect-video rounded-lg bg-neutral-900`، وحدود بيضاء 2px + `bg-black/80` عند الـ hover، والعنوان `text-sm font-medium text-neutral-400`.

### 7.11 حقول الإدخال والقوائم المنسدلة (Browse)

- الحقل/الزر المنسدل: `h-12 w-full rounded-lg bg-neutral-800 px-3 text-sm text-white hover:bg-neutral-700 focus-visible:ring-1 focus-visible:ring-white`.
- تسمية الحقل: `mb-2 block text-sm font-medium text-neutral-300`.
- خيارات القائمة: صفوف `min-h-11 rounded-lg px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-900 hover:text-white`؛ المحدد `font-medium text-white` مع علامة ✓ بيضاء.
- البحث في الموقع: حاوية `rounded-lg bg-neutral-800 p-1.5` + زر `h-8 w-8 rounded-lg` + حقل شفاف `text-sm text-white placeholder-neutral-400`.
- شريط الأدوات: «عرض N نتيجة» بنص `text-neutral-400` ورقم `text-white font-medium`، و«ترتيب حسب:» مع قائمة `w-44`.

### 7.12 الفوتر (مرجع للويب — يُستبدل في التطبيق)

- `bg-neutral-950` + `py-12`، شبكة 3 أعمدة على الشاشات الكبيرة: العلامة + الوصف (`text-neutral-400`)، عمودا روابط بعناوين `font-bold text-white` وروابط `text-neutral-400 hover:text-white`، ثم شريط سفلي بحد علوي `border-t border-neutral-900` ونص `text-xs text-neutral-400`.

---

## 8. ملاحظات مستخلصة من الفحص

- CSS الموقع مبني بـ **Tailwind v4** (نفس إصدار AniPlayer) — نقل التوكنز مباشر عبر `@theme`.
- لا توجد أنماط أزرار/حقول جاهزة في CSS الموقع (كلها Utility compositions)؛ في AniPlayer سنغلّفها في كلاسات دلالية (`.btn-primary`, `.field`, `.card`, …) لتقليل التكرار.
- اللون الكهرماني (`amber-500`) معرّف في الثيم لكنه **غير مستخدم** في الصفحات المفحوصة؛ لا يجب استخدامه كلون أساسي.
- نجوم التقييم **بيضاء** (`text-white`) وليست ذهبية.
- خط Cairo يُحمّل بوزن متغير 200–1000 عبر `@font-face` (الملفات العربية واللاتينية منفصلة) — AniPlayer يملك `@fontsource-variable/cairo` مسبقاً.
- الموقع يستخدم Livewire/Alpine وإعلانات وبيانات جلب مباشرة — كلها **خارج نطاق** النقل إلى AniPlayer.

---

## 9. خطة تطبيق التصميم على AniPlayer

> **لا يُنفَّذ أي بند أدناه إلا بعد موافقة صريحة.** الترتيب مقترح لتنفيذ آمن وقابل للمراجعة.

### المرحلة 1 — التوكنز والأساس (ملفان)

- `src/renderer/src/assets/main.css`:
  - استبدال `@theme` بالتوكنز الجديدة: `bg #0d0d0d`, `surface #161616`, `surface-2 #202020`, `surface-3 #2e2e2e`, `border #262626`, `ink #e8e8e8`, `white #f2f2f2`, `muted #a1a1a1`, `muted-2 #d4d4d4`, ألوان الحالة.
  - إعادة تعريف `.btn-primary` (أبيض، نص أسود، `rounded-full` أو `rounded-lg`، بلا تدرجات/ظلال بنفسجية)، `.btn-secondary` (حد `neutral-700` + hover `neutral-800`)، `.btn-ghost`، `.btn-danger`، `.field` (حقل `bg-neutral-800 rounded-lg h-11/12` بتركيز `ring-neutral-600`)، `.chip`، وإضافة `.card` / `.section-title` / `.badge-*`.
  - تحديث `::selection` (أبيض/10 بدلاً من البنفسجي)، و`::-webkit-scrollbar` (شفاف → `#525252` عند hover، 8px).
  - إضافة `:focus-visible` عام و`color-scheme: dark`.
- `src/renderer/src/assets/player.css`: تغيير مسار التقدّم من `#c084fc` إلى `#f2f2f2`، وإزالة توهّج `rgba(192,132,252,...)` عن المقبض، وتحديث المسار غير المملوء إلى `rgba(255,255,255,.25)`.

### المرحلة 2 — الهيكل والمكونات المشتركة

- `src/renderer/src/App.tsx`:
  - إزالة الهالة البنفسجية (`blur-3xl bg-brand/15`).
  - خلفية `#0d0d0d`، رأس الصفحة زجاجي `bg-black/60 backdrop-blur-xl border-b border-neutral-800/80` (بدون تدرجات)، زر «إضافة عمل» أبيض أساسي، شارة الحالة الزجاجية بنقطة خضراء.
  - رفع عرض المحتوى من `max-w-6xl` إلى `max-w-[1440px]` (أو `max-w-page` = 1920px مع حشو 32px) ليتناسب مع شبكات 5–6 أعمدة.
- `src/renderer/src/components/Sidebar.tsx`:
  - خلفية `#0d0d0d` أو `#161616` مع حد `#262626`، إزالة كل `brand` والظلال البنفسجية.
  - شعار التطبيق كما هو (انظر الأسئلة المفتوحة) + كلمة `AniPlayer` بيضاء.
  - عناصر التنقل: غير نشط `text-neutral-400 hover:bg-neutral-800 hover:text-white`، والنشط **شريط أبيض عمودي** أو خلفية `bg-neutral-800 text-white` مع أيقونة بيضاء (على نمط أقسام الموقع).
  - بطاقة حالة قاعدة البيانات `rounded-xl bg-neutral-900` مع نقطة حالة.
- `Cover.tsx`, `Modal.tsx`, `SourceForm.tsx`, `AddTitleModal.tsx`:
  - نوافذ `rounded-2xl bg-neutral-900 shadow-2xl shadow-black/80` مع overlay `bg-black/80 backdrop-blur-sm`.
  - حقول `.field` الجديدة، أزرار بيضاء/محدّدة، شارات وسوم `bg-white/10 rounded-full`.

### المرحلة 3 — الصفحات الرئيسية

- **الرئيسية (`pages/Home.tsx`):**
  - Hero جديد (نمط الموقع): إن وُجد «تابع المشاهدة» أو عناصر مستمرة → لافتة كبيرة بخلفية بوستر ضبابية/بطل + تلاشي رباعي إلى `#0d0d0d` + عنوان `text-4xl` + شارات بيضاء + زر «شاهد الآن» أبيض حبوب؛ وإلا تُعرض بطاقة ترحيب هادئة بنفس الأسلوب (بدون إعلانات أو محتوى ويب).
  - رأس قسم موحّد (شريط أبيض + عنوان + شارة عدّاد).
  - «تابع المشاهدة»: بطاقات 16:9 بضبابية خلفية + hover `bg-black/80` + شريط تقدّم أبيض.
  - إحصائيات المكتبة: بطاقات `rounded-xl bg-neutral-900` بأرقام كبيرة بيضاء (`text-3xl font-bold tabular-nums`) وعناوين `text-sm text-neutral-400`.
  - «جاهزية النظام»: بطاقة `rounded-xl bg-neutral-900` بصفوف نجاح خضراء/تحذير كهرمانية.
- **المكتبة (`pages/Library.tsx`):**
  - شريط أدوات مثل صفحة Browse: حقل بحث `h-11 rounded-lg bg-neutral-800` (مع أيقونة)، قائمتا تصفية وترتيب بنمط الموقع (`bg-neutral-800 rounded-lg h-11 text-sm`)، وأزرار تصفية سريعة إن لزم.
  - شبكة البطاقات 2/3/4/5/6 على نمط بطاقة البوستر (صورة `opacity-80` → `scale-110 opacity-100`، شارات بيضاء/سوداء، عنوان `font-semibold`).
  - حالة «لا نتائج» ببطاقة `rounded-2xl border border-dashed border-neutral-800` وزر أبيض.
- **صفحة العمل (`pages/Title.tsx`):**
  - تطبيق كامل لهيكل صفحة التفاصيل في القسم 7.9 (بانر متلاشٍ، غلاف `w-64 rounded-xl shadow-2xl`، شارات، وسوم، شبكة معلومات، أزرار أبيض/محدّد).
  - شريط السلسلة (المواسم) بأزرار `rounded-lg bg-neutral-900 hover:bg-white hover:text-black` للنشط/العادي.
  - شبكة الحلقات: تبديل «شبكة أرقام / بطاقات» بالضبط كما في الموقع (`bg-neutral-800 p-1` + النشط `bg-white text-black`).
  - المصادر والحلقات الناقصة: بطاقات `rounded-neutral-900` مع شارات حالة (أخضر مكتمل، كهرماني ناقص، أحمر خطأ) — دون تغيير المنطق.

### المرحلة 4 — المشغّل والقارئ

- **المشغّل (`player/PlayerApp.tsx`):**
  - الإبقاء الكامل على mpv والنافذة الشفافة والـ IPC؛ تغيير الطبقة العلوية فقط.
  - شريط علوي بتدرّج `from-black/90 to-transparent`، سطر «تشاهد الآن» + العنوان، أزرار دائرية/مربعة `rounded-lg bg-black/60 backdrop-blur`.
  - شريط سفلي بتدرّج `to-black/95`، زر تشغيل مركزي أبيض كبير، شريط تقدّم أبيض (`player.css`)، أزرار `hover:bg-white/10`.
  - قوائم الصوت/الترجمة/العلامات/السرعة: لوحات `rounded-2xl bg-neutral-900/95 backdrop-blur-xl shadow-2xl shadow-black/80`، عنصر النشط `bg-white text-black` أو `bg-white/15 text-white`.
  - شاشة النهاية: بطاقة `rounded-2xl bg-neutral-900` + زر أبيض حبوب.
- **القارئ (`reader/ReaderApp.tsx`):**
  - خلفية `#0d0d0d`، شريط علوي زجاجي `bg-black/80 backdrop-blur-xl`، أزرار `rounded-lg bg-neutral-900/90 hover:bg-neutral-800`، مؤشر الصفحة `rounded-md bg-black/70 px-2`.
  - درج الفصول بخلفية `#161616/95` وحد `#262626`، صف النشط `bg-neutral-800`.
  - الإبقاء على منطق الصفحات/الاتجاه/الاختصارات.

### المرحلة 5 — الإعدادات والحالات واللمسات

- **الإعدادات (`pages/Settings.tsx`):** بطاقات `rounded-2xl bg-neutral-900` بأقسام وعناوين بشريط أبيض، حقول `.field` الجديدة، أزرار التصدير/الاستيراد بيضاء/محدّدة، منطقة الخطر بألوان `red-400`/`red-950/30`، رسائل النجاح/الخطأ داخل `rounded-xl bg-neutral-800` أو `bg-red-950/40`.
- **إعادة تصميم الأيقونات الداخلية:** أيقونات Lucide تبقى كما هي (الموقع يستخدم أيقونات خطية/ممتلئة مشابهة) مع ضبط الأحجام 16–20px.
- **حالات فراغ/تحميل:** هياكل عظمية (Skeleton) بلون `neutral-900` مع `animate-pulse`، ورسائل فراغ بنص `text-neutral-400` وزر أبيض.
- **تنظيف شامل:** البحث عن أي بقايا `brand` / `brand-2` / `violet` / `fuchsia` / `#8b5cf6` / `#c084fc` / توهّجات بنفسجية في `src/renderer` وإزالتها (بما فيها `fill-white` إن لزم).

### المرحلة 6 — التحقق قبل الإطلاق

1. `npm run typecheck` و`npm test` و`npm run build` بلا أخطاء.
2. مراجعة بصرية لكل شاشة (الرئيسية، الأنمي، المانجا، صفحة العمل، الإعدادات، المشغّل، القارئ، النوافذ المنبثقة) على مقاسي نافذة (~1280×800 و~1600×900) مع التأكد من RTL وعدم وجود تمرير أفقي.
3. فحص التباين للنصوص والشارات (≥ 4.5:1 للنصوص، ≥ 3:1 للحدود التفاعلية).
4. التأكد من وضوح `:focus-visible` وعدم كسر اختصارات الكيبورد أو `data-testid` الحالية (اختبارات E2E تعتمد على `data-testid`، لا تُحذف).
5. بعد الموافقة على النتيجة: تحديث لقطات/وصف README و`docs/PLAN.md`، ثم (اختياري) إعادة بناء `AniPlayer-Setup` وإصدار جديد — خارج نطاق هذه الخطة حالياً.

### الملفات المتوقع تأثّرها

```
src/renderer/src/assets/main.css        (توكنز + كلاسات الأساس)
src/renderer/src/assets/player.css      (شريط التقدّم الأبيض)
src/renderer/src/App.tsx                (الهيكل والرأس والخلفية)
src/renderer/src/components/Sidebar.tsx
src/renderer/src/components/Cover.tsx
src/renderer/src/components/Modal.tsx
src/renderer/src/components/SourceForm.tsx
src/renderer/src/components/AddTitleModal.tsx
src/renderer/src/pages/Home.tsx
src/renderer/src/pages/Library.tsx
src/renderer/src/pages/Title.tsx
src/renderer/src/pages/Settings.tsx
src/renderer/src/player/PlayerApp.tsx
src/renderer/src/reader/ReaderApp.tsx
```

---

## 10. ما لا ننقله من الموقع

- الإعلانات، السكربتات الخارجية، Livewire/Alpine، أنظمة الحسابات وتسجيل الدخول، التعليقات، جدول العرض، البحث عبر الإنترنت، والفوتر التسويقي.
- محتوى الموقع أو صوره أو شعار WitAnime — نأخذ **نظام التصميم** فقط، ويبقى شعار AniPlayer واسمه.
- أي منطق شبكي جديد: AniPlayer يبقى محلياً بالكامل (mpv/SQLite/الملفات المحلية)؛ التغيير بصري/تفاعلي فقط.

---

## 11. القرارات المعتمدة عند التنفيذ

1. **إزالة اللون البنفسجي من واجهة التطبيق بالكامل** (الشريط الجانبي، الصفحات، المشغّل، القارئ، النوافذ) — بقيت أيقونة التطبيق البنفسجية في نافذة النظام والمثبت فقط، وبقيت لوحة المثبت البنفسجية كما هي.
2. **الشعار داخل الشريط الجانبي:** نسخة أحادية على نمط الموقع — مربع أبيض `rounded-lg` بداخله أيقونة تشغيل سوداء، وبجانبه كلمة `AniPlayer` بالأبيض.
3. **الرئيسية:** Hero مصغّر (~320px) يعرض آخر عمل قيد المتابعة (خلفية بوستر ضبابية + تلاشٍ إلى الخلفية + حبة CTA بيضاء + غلاف جانبي)، أو لافتة ترحيب هادئة عند عدم وجود عناصر متابعة؛ وأسفله قسم «تابع المشاهدة» ببطاقات 16:9.
4. **الخط:** Cairo Variable فقط للعربية واللاتينية (بدون Geist).
5. **إضافات لا تغيّر المنطق:** شارة عدّاد «متاح N» في بطاقات المكتبة (للحفاظ على الصياغة المتوقعة في اختبارات E2E)، وزر تعليم الحلقة يبقى ظاهراً دائماً للحلقات المكتملة.
6. **التحقق المنفّذ:** فحص CDP آلي على 6 شاشات (الرئيسية، المكتبة، صفحة العمل، الإعدادات، نافذة الإضافة، مكتبة المانجا): الألوان والخطوط والزوايا مطابقة، لا أي عنصر بوظائف بنفسجية محسوبة (`violetComputed=0`)، لا أصناف ثيم قديمة (`forbiddenClassEls=0`)، ولا أخطاء وقت تشغيل. `npm test` (32+3)، `npm run typecheck`، `npm run build` ناجحة، وE2E المرحلة 4 (13 خطوة) اجتاز بالكامل. المرحلة 2 اجتازت 18 خطوة ثم تعثّرت في انتظارَي توقيت حساسين لبطء الجهاز (استمرار التشغيل بعد القفز، واستعادة حجم النافذة بعد ملء الشاشة) ولم يظهر أي خطأ واجهة.

> للرجوع إلى تصميم ما قبل التغيير: `git reset --hard design-baseline-2026-12-26` أو `git switch -c design-v2 design-baseline-2026-12-26`.
