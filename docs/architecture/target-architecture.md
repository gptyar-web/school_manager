# معماری هدف School Manager

## ۱. اصول معماری

- یک برنامه وب واحد، بدون iframe و بدون سه اپلیکیشن مستقل.
- Supabase متصل‌شده تنها زیرساخت داده و Auth است؛ پروژه جدید ساخته نمی‌شود.
- PostgreSQL و جداول موجود منبع حقیقت هستند.
- یک پوسته Frontend فارسی و RTL، ماژولار و واکنش‌گرا.
- مجوز در دیتابیس و Edge Function اعمال می‌شود؛ UI صرفاً تجربه کاربری را کنترل می‌کند.
- سازگاری عقب‌رو تا پایان مهاجرت حفظ می‌شود.
- هیچ انتقال داده‌ای بدون نگاشت تأییدشده، شمارش قبل/بعد و برنامه rollback انجام نمی‌شود.

## ۲. لایه‌ها

### رابط کاربری

پیشنهاد پیاده‌سازی: React + TypeScript + Vite، با ساختار feature-first، کامپوننت‌های مشترک، React Router، TanStack Query یا الگوی معادل، و Supabase JS v2.

- پوسته واحد: Login، Dashboard، Navigation، Global Search، Notification Center و Profile.
- ماژول‌ها: identity، users، students، staff، academics، grades، attendance، delays، timetable، exams، homework، discipline، calendar، forms، polls، extracurricular، appointments، bells، messaging، reports و settings.
- فارسی/RTL به‌صورت پیش‌فرض؛ فونت Vazirmatn؛ پشتیبانی صفحه‌کلید و موبایل.
- تبدیل تاریخ شمسی در لایه نمایش؛ ذخیره date/timestamptz استاندارد در DB.
- منو از capabilityهای سرور ساخته می‌شود؛ نقش به‌تنهایی برای تصمیم UI کافی نیست.

### سرویس برنامه

- لایه service برای query و RPC؛ UI نباید مستقیماً منطق پیچیده SQL یا قواعد نقش را پیاده کند.
- Edge Function برای عملیات حساس: مدیریت حساب، پیوند هویت، ارسال پیام، فایل‌های حساس، import و عملیات مدیریتی.
- RPCهای تراکنشی برای نمره، حضور، ظرفیت، زمان‌بندی، صف، اعتراض و انتقال کلاس.
- Realtime فقط برای اعلان‌ها، وضعیت صف و داشبوردهایی که نیاز واقعی دارند.

### داده و امنیت

- جداول فعلی System و kh2 و sb2 تا پایان ممیزی تفصیلی حفظ می‌شوند.
- جداول جدید با پیشوند sm_ ساخته می‌شوند تا با ۱۹۸ جدول موجود تداخل نام نداشته باشند.
- جداول خصوصی هویت/رازها در schema غیرقابل‌دسترسی از Data API نگهداری می‌شوند.
- RPCهای public تنها در صورت نیاز و با GRANT حداقلی و کنترل actor/role منتشر می‌شوند.
- تمام جداول جدید دارای RLS و سیاست‌های صریح هستند؛ برای دسترسی Data API باید GRANT نیز صریحاً تعریف شود.
- توکن Service Role فقط در Edge Function/محیط سرور؛ هرگز در Frontend.

## ۳. مدل یکپارچه بدون تخریب

### داده‌های آموزشی

جداول موجود profiles، grade_levels، classes، subjects، class_students، teacher_assignments، scores، school_settings، school_periods، timetable_entries، attendance_records، exams، assignments، notifications و سایر جدول‌های آموزشی حفظ می‌شوند.

### داده‌های اجرایی

kh2_people، kh2_delays، kh2_appeals، kh2_delay_changes، kh2_staff_profiles، kh2_teacher_assignments، kh2_student_records، kh2_class_moves، kh2_inbox_items و جدول‌های kh2_private حفظ می‌شوند.

### School Bells

sb2_jobs و sb2_logs به‌عنوان سوابق پایدار صف و ارسال حفظ می‌شوند. sb2_state تا زمان انتقال کنترل‌شده به‌عنوان منبع سازگاری باقی می‌ماند. تبدیل JSON به جداول رابطه‌ای باید مرحله‌ای، قابل مقایسه و برگشت‌پذیر باشد.

### پرونده مرکزی دانش‌آموز

پرونده مرکزی در مرحله اول یک read model/RPC تجمیعی خواهد بود؛ نه کپی همه اطلاعات در یک جدول. هر رویداد منبع خود را نگه می‌دارد و خروجی تجمیعی شامل source_system، source_record_id، occurred_at و نوع رویداد خواهد بود.

## ۴. تفکیک معنایی رویدادها

| رویداد | منبع | معنای مستقل |
|---|---|---|
| حضور/غیبت در جلسه درس | attendance_records | حضور در کلاس/درس مشخص |
| وضعیت دفتر دیجیتال دبیر | kh2_private.ledger_entries | حضور و ارزیابی روزانه دفتر دبیر |
| تأخیر ورود به مدرسه | kh2_delays | ثبت تأخیر هنگام ورود |
| تأخیر در زنگ | attendance_records با status=late | دیر رسیدن به جلسه درس |
| خروج زودهنگام | attendance_records | خروج از جلسه/مدرسه پیش از پایان |

گزارش جامع می‌تواند این رویدادها را کنار هم نشان دهد اما نباید آن‌ها را در یک شمارنده یا نوع رویداد بدون منشأ ادغام کند.

## ۵. صف و ارتباطات

- صف فعلی sb2_jobs حفظ می‌شود.
- idempotency key برای هر پیام، منبع، مقصد و نوبت ارسال یکتا است.
- وضعیت نتیجه نامشخص پس از timeout باید به بررسی دستی/تطبیق برسد؛ retry خودکار ممنوع مگر خطای قطعی و سیاست مشخص.
- ارسال فوری، زمان‌بندی، لغو، فایل و گزارش API باید از Edge Function انجام شود.
- توکن‌های ایتا و بله در Vault یا رمزنگاری سروری نگهداری می‌شوند؛ پاسخ تنظیمات فقط token_configured و وضعیت اتصال را می‌دهد.
- ارسال واقعی فقط با تأیید صریح مدیر و مقصد آزمایشی مجاز است.

## ۶. معماری هویت

Supabase Auth شناسه ورود مرکزی خواهد بود. برای هر حساب، نقش‌ها در مدل چندنقشی نگهداری می‌شوند و روابط legacy فقط با اثبات مالکیت و تأیید مدیر ثبت می‌شوند. جزئیات در [مدل هویت و مجوزها](identity-and-authorization.md) آمده است.

## ۷. مهاجرت و سازگاری

- Migrationها افزایشی، نسخه‌بندی‌شده و idempotent طراحی می‌شوند.
- جداول قدیمی حذف یا rename نمی‌شوند.
- adapterها در دوره انتقال، RPC و APIهای قدیمی را حفظ می‌کنند.
- تغییر Frontend قبل از تثبیت mapping و RLS انجام نمی‌شود.
- هر مرحله دارای preflight، backup، شمارش قبل/بعد، آزمون نقش و rollback است.

## ۸. آزمون‌های پذیرش

- Auth: ورود، خروج، reset، تغییر رمز اولیه، MFA مدیر، revoke session.
- Authorization: مدیر، معاون، دبیر، دانش‌آموز، نماینده درب و نماینده کلاس؛ تلاش cross-class و self-review.
- Data: عدم ترکیب سال تحصیلی/کلاس، نمره ناقص، انتقال کلاس و تاریخچه.
- Messaging: Mock provider، duplicate، timeout نامشخص، cancel و recovery.
- Files: private bucket، signed URL کوتاه‌مدت، MIME/size/signature validation.
- Reports: XLSX واقعی، حفظ صفر ابتدایی کد ملی، RTL و چاپ A4.
- Browser: موبایل/دسکتاپ، RTL، keyboard navigation و خطاهای شبکه.
