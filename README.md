# سامانه هوشمند مدیریت کیمیا سرام

نسخه نمایشی گردش دیجیتال حواله.

حواله در نرم‌افزار فروش کارخانه صادر می‌شود. اینجا تصویر یا PDF همان حواله بارگذاری می‌شود، مسئولان تأیید می‌کنند و پس از تأیید مدیرعامل همان پرونده به باسکول و بایگانی فروش می‌رود.

حساب‌های آزمایشی: `ceo`، `salesmgr`، `finance`، `account`، `sales`، `scale`، `archive`، `admin` با رمز `1234`. کاربر جدید از تب «ثبت‌نام» حساب می‌سازد.

چاپ اجباری نیست. مهر و امضا فقط نمایشی‌اند.

---

## انتشار خودکار (وب، اندروید، ویندوز، مک، لینوکس)

با هر push روی شاخه `main`، GitHub Actions خودکار یک نسخه جدید می‌سازد (`.github/workflows/release.yml`):

| پلتفرم | خروجی | به‌روزرسانی |
|---|---|---|
| وب / آیفون / آیپد / هر مرورگر | GitHub Pages (قابل نصب به‌صورت PWA) | اعلان «نسخه جدید» داخل برنامه، با یک کلیک جایگزین می‌شود |
| اندروید | `KimiaCeram-x.y.z.apk` | اعلان نسخه جدید → دانلود APK → نصب روی نسخه قبلی (جایگزین می‌شود) |
| ویندوز | `KimiaCeram-Setup-x.y.z.exe` | دانلود و نصب خودکار + دکمه «نصب و راه‌اندازی مجدد» |
| لینوکس | `KimiaCeram-x.y.z.AppImage` | مثل ویندوز |
| مک | `.dmg` (Intel و Apple Silicon) | اعلان + لینک دانلود (نصب خودکار نیاز به حساب Apple Developer دارد) |

صفحه دانلود: `https://<USER>.github.io/<REPO>/download.html`

### راه‌اندازی (یک‌بار)
1. ریپو را **Public** بسازید و همه فایل‌ها را آپلود کنید (شاخه `main`).
2. `Settings → Pages → Build and deployment → Source: GitHub Actions`
3. `Settings → Actions → General → Workflow permissions → Read and write permissions`
4. بعد از push، تب **Actions** را ببینید؛ حدود ۱۵ تا ۲۰ دقیقه بعد نسخه در **Releases** ظاهر می‌شود.

### نسخه‌دهی
شماره نسخه = `MAJOR.MINOR` از `package.json` + شماره اجرای workflow (مثلاً `1.0.7`). هر push یک نسخه جدید است. برای نسخه بزرگ‌تر فقط `version` در `package.json` را به `1.1.0` یا `2.0.0` تغییر دهید.

### امضای اندروید
برای اینکه APK جدید روی قدیمی نصب شود، کلید امضا باید همیشه یکی باشد. به‌صورت پیش‌فرض از `signing/kimia-release.p12` (کلید آزمایشی داخل ریپو) استفاده می‌شود. برای کلید اختصاصی، در `Settings → Secrets and variables → Actions` این‌ها را بسازید: `ANDROID_KEYSTORE_BASE64`، `ANDROID_KEYSTORE_PASSWORD`، `ANDROID_KEY_ALIAS`. بعد از انتخاب کلید، دیگر آن را عوض نکنید.

### اجرای محلی
- `npm run dev:web` — اجرای نسخه مستقل
- `npm run build:web` / `build:desktop` / `build:android`

> فایل‌های اصلی پروژه (TanStack Start و `src/routes`) دست‌نخورده‌اند؛ لایه انتشار فقط فایل اضافه کرده است (`index.html`، `src/main.tsx`، `src/web/`، `vite.config.web.ts`، `desktop/`، `.github/`).

---

## اتصال به Supabase (حساب و پرونده مشترک بین همه دستگاه‌ها)

بدون این تنظیمات برنامه مثل قبل محلی کار می‌کند. با تنظیم آن، ثبت‌نام/ورود واقعی، پرونده‌های مشترک، اعلان لحظه‌ای و ذخیره فایل حواله در سرور فعال می‌شود.

1. در [supabase.com](https://supabase.com) یک **New project** بسازید.
2. `SQL Editor → New query` → محتوای `supabase/schema.sql` را Paste و **Run** کنید (فقط یک بار).
3. `Authentication → Sign In / Providers → Email` → گزینه **Confirm email** را **خاموش** کنید.
4. `Project Settings → API`: مقدار **Project URL** و کلید **anon (publishable)** را کپی کنید.
5. در GitHub: `Settings → Secrets and variables → Actions → Variables → New repository variable`:
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_ANON_KEY` = کلید anon
6. یک push جدید بزنید (یا `Run workflow`) تا نسخه جدید با اتصال ساخته شود.

**اولین کسی که ثبت‌نام کند مدیر سیستم می‌شود.** بقیه پس از ثبت‌نام «در انتظار تأیید» هستند و مدیر سیستم از صفحه «کارکنان» آن‌ها را فعال می‌کند.

محدودیت فعلی: کنترل دسترسی هر نقش (چه کسی می‌تواند کدام مرحله را تأیید کند) فقط در رابط برنامه اعمال می‌شود، نه در دیتابیس.
