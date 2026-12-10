# خط مبنای امنیت — پروژه Supabase موجود

## ۱. کنترل‌های مثبت مشاهده‌شده

- تمام ۱۴۷ جدول public در زمان بررسی RLS فعال داشتند.
- جدول‌های kh2_* و sb2_* دسترسی مستقیم anon/authenticated ندارند و از مسیر RPC/Edge Function استفاده می‌کنند.
- Bucketهای فعلی private هستند.
- تصاویر kh2 از RPC کنترل دسترسی و signed URL استفاده می‌کنند.
- فایل‌های assignment-files برای مالک/کاربر مجاز کنترل می‌شوند.
- Bucket sb2-private با policy محدودکننده از دسترسی مستقیم anon/authenticated محافظت می‌شود.
- school-unified-security توکن را با Auth اعتبارسنجی می‌کند و وضعیت نشست مدیر را با RPC سمت سرور بررسی می‌کند.
- school-unified-admin پیش از مدیریت حساب، نقش manager و نشست معتبر مدیر را بررسی می‌کند.
- صف School Bells نتیجه نامشخص را از خطای قطعی جدا می‌کند.

## ۲. یافته‌های Advisor

| یافته | تعداد | تفسیر |
|---|---:|---|
| Leaked Password Protection Disabled | ۱ | کنترل امنیتی Auth غیرفعال است؛ فعال‌سازی پس از تأیید مدیر توصیه می‌شود |
| Auth RLS Initialization Plan | ۳۵ | فراخوانی auth.* در policyها می‌تواند در هر ردیف دوباره ارزیابی شود |
| SECURITY DEFINER قابل اجرا توسط authenticated | ۷۷ | نیازمند بازبینی تک‌به‌تک؛ بعضی RPCها عمداً ورودی مجاز برنامه هستند |
| Multiple Permissive Policies | ۳۳ | احتمال هزینه اضافی ارزیابی policy؛ ادغام فقط پس از آزمون دسترسی |
| RLS Enabled No Policy | ۵۳ | شامل جداول خصوصی/داخلی؛ معمولاً deny-by-default و لزوماً آسیب‌پذیری نیست |
| Unindexed Foreign Keys | ۷۸ | ریسک کارایی؛ باید بر اساس query plan اولویت‌بندی شود |
| Unused Index | ۵۴ | فقط پس از بررسی بار واقعی و پنجره زمانی مناسب تصمیم به حذف گرفته شود |

## ۳. نقاط حساس

### هویت و نشست

- System و kh2 حساب‌های مستقل دارند.
- School Bells هنوز login/session اختصاصی sb2_admins و sb2_sessions دارد.
- school-bells-v2 برای مدیریت وب از x-school-session استفاده می‌کند؛ این مسیر باید در معماری ورود واحد با JWT معتبر Supabase Auth جایگزین یا پشت adapter امن قرار گیرد.
- school-unified-security و school-unified-admin نقطه شروع هستند، اما باید در کنار RLS و آزمون نقش‌ها بازبینی شوند.

### توابع SECURITY DEFINER

قبل از هر تغییر:
1. متن کامل تابع و search_path بررسی شود.
2. نقش مالک و مجوز EXECUTE مشخص شود.
3. actor از auth.uid() یا توکن اعتبارسنجی‌شده استخراج شود؛ از ورودی آزاد کاربر پذیرفته نشود.
4. ورودی‌ها، شناسه هدف و دامنه کلاس/درس بررسی شوند.
5. آزمون anon، authenticated، service_role و نقش‌های واقعی اجرا شود.

هیچ GRANT یا REVOKE انبوهی روی تمام توابع انجام نشود.

### Storage

Bucketهای فعلی private هستند:
- assignment-files: سقف ۲۰ MiB
- kh2-student-photos: سقف ۳ MiB
- sb2-private: سقف ۱۰ MiB
- سایر Bucketهای پروژه نیز private هستند و نباید با Migration مدرسه تغییر کنند.

سیاست‌های Storage موجود باید حفظ شوند. فایل جدید با نام تصادفی، MIME واقعی، بررسی امضای فایل، محدودیت حجم و signed URL کوتاه‌مدت ذخیره شود.

### Migration و Data API

از ۳۰ اکتبر ۲۰۲۶، جدول‌های جدید public به‌صورت خودکار برای Data API/GraphQL منتشر نمی‌شوند. Migrationهای جدید باید GRANT، RLS و policy را صریحاً تعریف کنند و نباید به default privileges تکیه کنند.
مرجع: https://supabase.com/changelog/breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically

## ۴. اقدامات اولویت‌دار

1. فعال‌سازی Leaked Password Protection پس از تأیید مالک پروژه.
2. تهیه inventory دقیق از ۷۷ تابع SECURITY DEFINER و تست privilege.
3. بازبینی CORS، origin allowlist، JWT validation و rate limit تمام Edge Functionها.
4. حذف ورود مستقل School Bells فقط پس از مهاجرت امن حساب مدیریت.
5. بازبینی policyهای Storage و مسیر signed URL.
6. اصلاح RLS initplan با (select auth.uid()) یا الگوی مناسب، فقط با regression test.
7. بررسی indexها بر اساس explain/analyze و آمار واقعی.
8. آزمون MFA مدیر، تغییر رمز اولیه، revoke all sessions و جلوگیری از self-review.

## ۵. وضعیت تغییرات

این گزارش فقط‌خواندنی است. هیچ Advisor، policy، secret، bucket، Auth setting، جدول یا Edge Function در این مرحله تغییر نکرده است.
