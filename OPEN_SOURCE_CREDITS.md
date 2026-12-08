# OPEN_SOURCE_CREDITS

Budget: 0 SAR. No paid service, no API key, no card. All items below were checked on 2026-12-08.

| المورد | الرابط | الترخيص / الشروط | الاستخدام |
|---|---|---|---|
| الخطوط: system font stack (system-ui, Segoe UI, Roboto, Noto Sans Arabic إن وُجد على الجهاز) | لا تنزيل ولا ملف خط | لا يوجد ملف مضمّن، فلا ترخيص | النصوص. بدون طلبات خارجية وأسرع تحميلًا |
| الأيقونات: رمزا اللغة والوضع الليلي | رسم SVG بسيط داخل index.html | رسم أصلي للمشروع | الواجهة |
| المكتبات | لا توجد. HTML + CSS + JavaScript فقط | لا ينطبق | التطوير |
| الشعار والصور المشتقة | الملف الرسمي الذي أرسله المستخدم (assets/img/logo-original.jpg) | ملك المستخدم. المشتقات تغيير حجم وقص فقط | الهوية |
| صور الأغلفة في البطاقات | تُحمَّل مباشرة من خادم المصدر (GamerPower وSteam CDN وEpic CDN) ولا تُنسخ | حقوق أصحاب الألعاب. تُعرض كمعاينة للعرض مع رابط المتجر | بطاقات العروض |
| البيانات: GamerPower API | https://www.gamerpower.com/api-read | مجاني بدون مفتاح. يشترط ذكر المصدر. الحد الأقصى 10 طلبات/ثانية حسب دراسة المصادر | عروض المجاني الآن |
| البيانات: CheapShark API | https://apidocs.cheapshark.com/ | مجاني بدون مفتاح. يشترط User-Agent واضحًا واستخدام روابطه (redirect) | تخفيضات Steam |
| البيانات: Epic free games feed | https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions | غير موثق رسميًا، بدون ضمان استمراره. المحول يعمل: ظهر عرض Epic مجاني واحد على الأقل (Strange Antiquities) ودُمج مع GamerPower لأنه نفس العرض | عروض Epic المجانية |
| أدوات الاختبار | Python 3 + Google Chrome headless (CDP) | PSF License / Chrome ToS، أدوات محلية فقط | tests/run_tests.py |

## قيود
- لا تُعرض الأسعار بدولة غير الولايات المتحدة. CheapShark يعطي سعر متجر US بالدولار.
- التقييم يظهر فقط حين يقدمه المصدر (Steam %). التنزيلات والمطور "غير متوفر" ولا تُختلق.
- GamerPower: المحرك يقرأ مرة واحدة لكل تشغيل، لا يوجد استعلام من متصفح الزائر.

- Apple iTunes Search/Lookup API and Apple Marketing Tools RSS: public endpoints, used within the ~20 calls/min guidance.
- Slickdeals, mydealz, Dealabs, Chollometro public RSS: headline candidates only, unverified, not displayed.
