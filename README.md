# دستیار هوشمند آزمون ریاضی

این مخزن شامل رابط GitHub Pages و کد اولیه سرور Gemini است.

## فایل‌های این بسته
- `index.html`: رابط کاربری فارسی
- `config.js`: نشانی سرور API (پس از میزبانی باید تغییر کند)
- `server.js`: سرور امن برای دریافت PDF، فراخوانی Gemini و ساخت Word
- `package.json`: وابستگی‌های Node.js
- `.env.example`: نمونه متغیرهای محیطی؛ کلید واقعی را اینجا یا در GitHub قرار ندهید

## نکته استقرار
GitHub Pages فقط رابط کاربری ایستا را اجرا می‌کند. برای تحلیل PDF و ساخت Word باید `server.js` روی یک میزبان دارای Node.js اجرا شود. در تنظیمات محیطی میزبان، `GEMINI_API_KEY` را ثبت کنید. مقدار `FRONTEND_ORIGIN` را برابر `https://mathchb.github.io` بگذارید.

پس از دریافت نشانی HTTPS سرور، آن را در `config.js` به‌جای `https://YOUR-BACKEND-URL` قرار دهید.

## انتشار رابط در GitHub Pages
محتویات پوشه را در ریشه مخزن `math-exam-assistant` بارگذاری کنید و در Settings → Pages، شاخه `main` و پوشه `/ (root)` را انتخاب کنید.
