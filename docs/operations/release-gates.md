# دروازه‌های انتشار و عملیات ایمن

## پیش از هر Migration

- [ ] Backup قابل‌بازیابی از Database، Auth و Storage تهیه شود.
- [ ] Restore در پروژه/محیط جداگانه با موفقیت انجام شود.
- [ ] Migrationهای ثبت‌شده و Patchهای خارج از تاریخچه تطبیق داده شوند.
- [ ] SQL و hash فایل بازبینی شود.
- [ ] هیچ DROP/DELETE/TRUNCATE یا تغییر نام جدول قدیمی وجود نداشته باشد.
- [ ] RLS، ACL، Function grants و Storage policies بررسی شوند.
- [ ] تست نقش مدیر، معاون، دبیر، دانش‌آموز و نماینده اجرا شود.
- [ ] تست MFA/AAL2 و نشست منقضی اجرا شود.
- [ ] داده ساختگی استفاده شود؛ هیچ پیام واقعی ارسال نشود.

## Secretهای Edge Function

`sm-auth` به متغیرهای محیطی زیر نیاز دارد:
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEYS` یا `SUPABASE_ANON_KEY`
- `SUPABASE_SECRET_KEYS` یا `SUPABASE_SERVICE_ROLE_KEY`
- `SCHOOL_MANAGER_ALLOWED_ORIGINS`
- `SCHOOL_BELLS_FUNCTION_URL` (برای اتصال حساب مدیر School Bells)

مقادیر در GitHub قرار نمی‌گیرند. هیچ Service Role Key در `config.js` یا Frontend مجاز نیست.

## آزمون‌های لازم

- Syntax و تست واحد.
- Auth و source resolver با شناسه‌های تکراری.
- تغییر رمز اولیه System و KH2.
- MFA و نشست AAL2 مدیر.
- اتصال دو حساب با اثبات هر دو رمز و شناسه سازگار.
- رد اتصال شناسه نامنطبق و نیاز به بررسی مدیر.
- RLS برای هر نقش.
- صف ارسال و timeout نامشخص با Mock.
- XLSX/CSV/PDF، RTL و حفظ صفر ابتدایی.
- آزمون موبایل و دسکتاپ.

## انتشار

- توسعه در Branch مستقل.
- Pull Request به `main`، ابتدا Draft.
- Merge فقط پس از CI و تأیید مدیر.
- Deploy Edge Function و اجرای Migration دو اقدام جداگانه‌اند.
- هیچ Deploy یا Migration در این مرحله انجام نشده است.
