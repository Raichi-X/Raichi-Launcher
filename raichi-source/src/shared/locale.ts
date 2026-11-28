export const launcherLocales=[['en','English'],['hi','हिन्दी'],['ar','العربية']]as const;
export type LauncherLocale=typeof launcherLocales[number][0];export const launcherScales=[.85,1,1.15,1.25]as const;
export function localePreference(value:unknown):LauncherLocale{return launcherLocales.some(row=>row[0]===value)?value as LauncherLocale:'en';}
export function scalePreference(value:unknown){return launcherScales.includes(value as typeof launcherScales[number])?value as number:1;}
/** Original launcher translations. Feature detail text without a translation uses English. */
const rows=String.raw`Java Home|जावा होम|الرئيسية Java
Home|होम|الرئيسية
Profiles|प्रोफ़ाइल|الملفات الشخصية
Accounts|खाते|الحسابات
Discover|खोजें|استكشاف
Servers|सर्वर|الخوادم
Skin Studio|स्किन स्टूडियो|استوديو المظهر
Screenshots|स्क्रीनशॉट|لقطات الشاشة
Store|स्टोर|المتجر
Mission Control|नियंत्रण केंद्र|مركز التحكم
Settings|सेटिंग्स|الإعدادات
Worlds|दुनिया|العوالم
Add-ons|ऐड-ऑन|الإضافات
Skins|स्किन|المظاهر
Downloads|डाउनलोड|التنزيلات
Notifications|सूचनाएँ|الإشعارات
Music|संगीत|الموسيقى
Search|खोजें|بحث
Search…|खोजें…|بحث…
Clear search|खोज साफ़ करें|مسح البحث
Close dialog|संवाद बंद करें|إغلاق النافذة
Loading|लोड हो रहा है|جارٍ التحميل
Loading…|लोड हो रहा है…|جارٍ التحميل…
Cancel|रद्द करें|إلغاء
Close|बंद करें|إغلاق
Save|सहेजें|حفظ
Apply|लागू करें|تطبيق
Done|हो गया|تم
Back|वापस|رجوع
Next|आगे|التالي
Remove|हटाएँ|إزالة
Delete|मिटाएँ|حذف
Retry|फिर कोशिश करें|إعادة المحاولة
Working…|काम जारी है…|جارٍ العمل…
Open|खोलें|فتح
Find anything|कुछ भी खोजें|البحث عن أي شيء
Command search|त्वरित खोज|البحث السريع
Search profiles, pages and settings…|प्रोफ़ाइल, पेज और सेटिंग्स खोजें…|ابحث في الملفات والصفحات والإعدادات…
Go to page|पेज पर जाएँ|انتقال إلى الصفحة
No matches|कुछ नहीं मिला|لا توجد نتائج
Try a page, profile or Minecraft version.|पेज, प्रोफ़ाइल या Minecraft संस्करण खोजें।|جرّب صفحة أو ملفًا شخصيًا أو إصدار Minecraft.
Appearance|रूप|المظهر
Accessibility|सुलभता|إمكانية الوصول
Minecraft folder|Minecraft फ़ोल्डर|مجلد Minecraft
Storage|स्टोरेज|التخزين
General|सामान्य|عام
Updates|अपडेट|التحديثات
Online setup|ऑनलाइन सेटअप|الإعداد عبر الإنترنت
About|परिचय|حول
MAKE IT YOURS|अपने अनुसार बनाएँ|اجعله خاصًا بك
One place for appearance, accessibility and your Minecraft folder.|रूप, सुलभता और Minecraft फ़ोल्डर एक जगह।|المظهر وإمكانية الوصول ومجلد Minecraft في مكان واحد.
Find a setting…|सेटिंग खोजें…|ابحث عن إعداد…
Raichi purple|Raichi बैंगनी|بنفسجي Raichi
Graphite surfaces, soft text and a restrained purple accent.|ग्रेफाइट सतहें, स्पष्ट टेक्स्ट और हल्का बैंगनी रंग।|أسطح داكنة ونص مريح ولمسة بنفسجية هادئة.
Animations|ऐनिमेशन|الحركات
Short fades, gentle tab changes and immediate button feedback.|हल्के बदलाव, सहज टैब और तुरंत बटन प्रतिक्रिया।|تلاشي قصير وانتقالات هادئة واستجابة فورية للأزرار.
Density|सघनता|الكثافة
Choose the spacing that feels right for your screen.|अपनी स्क्रीन के अनुसार जगह चुनें।|اختر المسافات المناسبة لشاشتك.
Comfortable|आरामदायक|مريح
Compact|सघन|مضغوط
Reduced motion|कम गति|تقليل الحركة
Keep the controls responsive while removing animated movement.|ऐनिमेशन हटाकर नियंत्रण उत्तरदायी रखें।|حافظ على استجابة عناصر التحكم مع إزالة الحركة.
Keyboard navigation|कीबोर्ड नेविगेशन|التنقل بلوحة المفاتيح
Visible focus, native text selection and Ctrl+K search.|स्पष्ट फ़ोकस, टेक्स्ट चयन और Ctrl+K खोज।|تركيز مرئي وتحديد نص وبحث عبر Ctrl+K.
Always available|हमेशा उपलब्ध|متاح دائمًا
Your Minecraft folder|आपका Minecraft फ़ोल्डर|مجلد Minecraft الخاص بك
Choose folder|फ़ोल्डर चुनें|اختيار مجلد
Start page|प्रारंभिक पेज|صفحة البدء
Pick where Raichi opens.|Raichi कहाँ खुले, चुनें।|اختر الصفحة التي يفتح عليها Raichi.
YOUR NEXT ADVENTURE|आपका अगला रोमांच|مغامرتك القادمة
Welcome to Raichi|Raichi में स्वागत है|مرحبًا بك في Raichi
Your worlds, profiles and look — ready when you are.|आपकी दुनिया, प्रोफ़ाइल और रूप — आपके लिए तैयार।|عوالمك وملفاتك ومظهرك جاهزة عندما تكون مستعدًا.
Personalize|अपने अनुसार बदलें|تخصيص
Close personalization|निजीकरण बंद करें|إغلاق التخصيص
Home profile|होम प्रोफ़ाइल|ملف الصفحة الرئيسية
Your next world starts here.|आपकी अगली दुनिया यहाँ से शुरू होती है।|عالمك القادم يبدأ هنا.
Open profile|प्रोफ़ाइल खोलें|فتح الملف الشخصي
Create profile|प्रोफ़ाइल बनाएँ|إنشاء ملف شخصي
Browse profiles|प्रोफ़ाइल देखें|تصفح الملفات
Your character|आपका किरदार|شخصيتك
Customize home|होम बदलें|تخصيص الرئيسية
Scene|दृश्य|المشهد
Character|किरदार|الشخصية
Default player|डिफ़ॉल्ट खिलाड़ी|اللاعب الافتراضي
Pose|मुद्रा|الوضعية
Floating|तैरता हुआ|عائم
Idle|स्थिर गतिविधि|خامل
Walking|चलता हुआ|يمشي
Still|स्थिर|ثابت
Show player|खिलाड़ी दिखाएँ|إظهار اللاعب
Auto rotate|स्वतः घुमाएँ|تدوير تلقائي
Idle actions|सामान्य गतिविधियाँ|حركات الخمول
Character greetings|किरदार का अभिवादन|تحيات الشخصية
Local voice, when available|उपलब्ध होने पर स्थानीय आवाज़|صوت محلي عند توفره
Skin library|स्किन लाइब्रेरी|مكتبة المظاهر
Your profile library|आपकी प्रोफ़ाइल लाइब्रेरी|مكتبة ملفاتك الشخصية
Choose a version and pick up where you left off|संस्करण चुनें और जहाँ छोड़ा था वहाँ से शुरू करें|اختر إصدارًا وتابع من حيث توقفت
Make the character yours|किरदार को अपना बनाएँ|اجعل الشخصية خاصة بك
Browse, preview and apply a skin|स्किन देखें, पूर्वावलोकन करें और लागू करें|تصفح مظهرًا وعاينه وطبّقه
Explore mods & packs|मॉड और पैक खोजें|استكشاف التعديلات والحزم
Find content for your selected setup|चुने गए सेटअप के लिए सामग्री खोजें|ابحث عن محتوى لإعدادك المحدد
PICK UP WHERE YOU LEFT OFF|जहाँ छोड़ा था वहाँ से शुरू करें|تابع من حيث توقفت
Recently played|हाल में खेला गया|لُعب مؤخرًا
All profiles|सभी प्रोफ़ाइल|كل الملفات
Your library starts here|आपकी लाइब्रेरी यहाँ से शुरू होती है|مكتبتك تبدأ هنا
Create a profile, then fill it with the things you enjoy.|प्रोफ़ाइल बनाएँ और अपनी पसंद की चीज़ें जोड़ें।|أنشئ ملفًا شخصيًا وأضف إليه ما تستمتع به.
Interface font|इंटरफ़ेस फ़ॉन्ट|خط الواجهة
Accent color|मुख्य रंग|لون التمييز
Interface movement|इंटरफ़ेस की गति|حركة الواجهة
Restore appearance defaults|डिफ़ॉल्ट रूप वापस लाएँ|استعادة المظهر الافتراضي
Launcher notifications|लॉन्चर सूचनाएँ|إشعارات المشغّل
Show launcher alerts|लॉन्चर सूचनाएँ दिखाएँ|إظهار تنبيهات المشغّل
Show desktop alerts|डेस्कटॉप सूचनाएँ दिखाएँ|إظهار تنبيهات سطح المكتب
Only notify while away|दूर होने पर ही सूचित करें|التنبيه عند الابتعاد فقط
Game launches and exits|गेम शुरू और बंद होना|تشغيل اللعبة وإغلاقها
Content installations|सामग्री इंस्टॉल होना|تثبيت المحتوى
Only problems|केवल समस्याएँ|المشكلات فقط
Alert position|सूचना की जगह|موضع التنبيه
Alert duration|सूचना की अवधि|مدة التنبيه
Close-to-tray reminder|ट्रे में बंद होने की याद|تذكير الإغلاق إلى شريط النظام
Never|कभी नहीं|أبدًا
Once per session|हर सत्र में एक बार|مرة في الجلسة
Every time|हर बार|كل مرة
Test notification|सूचना की जाँच|اختبار الإشعار
Refresh notification status|सूचना स्थिति ताज़ा करें|تحديث حالة الإشعارات
Launcher alerts|लॉन्चर सूचनाएँ|تنبيهات المشغّل
Home artwork|होम चित्र|صورة الرئيسية
Profile artwork|प्रोफ़ाइल चित्र|صورة الملف الشخصي
Import image|चित्र आयात करें|استيراد صورة
Your artwork|आपके चित्र|صورك
Use default artwork|डिफ़ॉल्ट चित्र उपयोग करें|استخدام الصورة الافتراضية
Apply artwork|चित्र लागू करें|تطبيق الصورة
Artwork crop preview|चित्र क्रॉप पूर्वावलोकन|معاينة اقتصاص الصورة
Select an image|चित्र चुनें|اختيار صورة
Horizontal focal point|क्षैतिज केंद्र बिंदु|نقطة التركيز الأفقية
Vertical focal point|लंबवत केंद्र बिंदु|نقطة التركيز الرأسية
Image name|चित्र का नाम|اسم الصورة
Save name|नाम सहेजें|حفظ الاسم
Favorite image|पसंदीदा चित्र|إضافة الصورة للمفضلة
Unfavorite image|पसंदीदा से हटाएँ|إزالة الصورة من المفضلة
Remove library copy|लाइब्रेरी की प्रति हटाएँ|إزالة نسخة المكتبة
Reload library|लाइब्रेरी फिर लोड करें|إعادة تحميل المكتبة
Language and display|भाषा और प्रदर्शन|اللغة والعرض
Interface language|इंटरफ़ेस की भाषा|لغة الواجهة
Interface size|इंटरफ़ेस का आकार|حجم الواجهة
English fallback|अंग्रेज़ी में वैकल्पिक टेक्स्ट|النص الاحتياطي بالإنجليزية
Core navigation, Home, settings and common controls are translated. Detailed feature explanations and external content may remain in English.|मुख्य नेविगेशन, होम, सेटिंग्स और सामान्य नियंत्रण अनुवादित हैं। विस्तृत विवरण और बाहरी सामग्री अंग्रेज़ी में रह सकती है।|تُرجمت عناصر التنقل الرئيسية والرئيسية والإعدادات وعناصر التحكم الشائعة. قد تبقى التفاصيل والمحتويات الخارجية بالإنجليزية.
Language changes do not alter player names, paths, server messages or Minecraft language.|भाषा बदलने से खिलाड़ी के नाम, पथ, सर्वर संदेश या Minecraft की भाषा नहीं बदलती।|تغيير اللغة لا يغيّر أسماء اللاعبين أو المسارات أو رسائل الخادم أو لغة Minecraft.
Use the size that fits your screen. Reset to 100% if a layout feels crowded.|अपनी स्क्रीन के अनुसार आकार चुनें। भीड़ लगे तो 100% पर वापस जाएँ।|اختر الحجم المناسب لشاشتك. أعده إلى 100% إذا بدت الواجهة مزدحمة.
Background and startup|पृष्ठभूमि और स्टार्टअप|الخلفية وبدء التشغيل
Show system tray icon|सिस्टम ट्रे आइकन दिखाएँ|إظهار رمز شريط النظام
Close to system tray|सिस्टम ट्रे में बंद करें|الإغلاق إلى شريط النظام
Minimize to system tray|सिस्टम ट्रे में छोटा करें|التصغير إلى شريط النظام
When you sign in to Windows|Windows में साइन इन करने पर|عند تسجيل الدخول إلى Windows
Windows login startup|Windows लॉगिन स्टार्टअप|بدء التشغيل عند دخول Windows
Do not start automatically|अपने आप शुरू न करें|عدم البدء تلقائيًا
Open launcher|लॉन्चर खोलें|فتح المشغّل
Start minimized|छोटा करके शुरू करें|البدء مصغرًا
Refresh window preferences|विंडो सेटिंग्स ताज़ा करें|تحديث إعدادات النافذة
Reload window preferences|विंडो सेटिंग्स फिर लोड करें|إعادة تحميل إعدادات النافذة
When Minecraft opens|Minecraft खुलने पर|عند فتح Minecraft
Hide launcher|लॉन्चर छिपाएँ|إخفاء المشغّل
Minimize to taskbar|टास्कबार में छोटा करें|التصغير إلى شريط المهام
Keep launcher open|लॉन्चर खुला रखें|إبقاء المشغّل مفتوحًا
Focus launcher after playing|खेलने के बाद लॉन्चर आगे लाएँ|التركيز على المشغّل بعد اللعب
Opening your workspace…|आपका कार्यक्षेत्र खुल रहा है…|جارٍ فتح مساحة عملك…
Your workspace could not open|आपका कार्यक्षेत्र नहीं खुल सका|تعذر فتح مساحة عملك
Create a profile|प्रोफ़ाइल बनाएँ|إنشاء ملف شخصي
Name|नाम|الاسم
Profile name|प्रोफ़ाइल का नाम|اسم الملف الشخصي
Offline player name|ऑफ़लाइन खिलाड़ी का नाम|اسم اللاعب المحلي
Minecraft version|Minecraft संस्करण|إصدار Minecraft
Loader|लोडर|محمّل التعديلات
Version|संस्करण|الإصدار
Create|बनाएँ|إنشاء
Edit offline identity|ऑफ़लाइन पहचान बदलें|تعديل الهوية المحلية
Offline profile identity|ऑफ़लाइन प्रोफ़ाइल पहचान|هوية الملف المحلي
Save identity|पहचान सहेजें|حفظ الهوية
Saving…|सहेजा जा रहा है…|جارٍ الحفظ…
Keep profile|प्रोफ़ाइल रखें|الاحتفاظ بالملف
Remove profile|प्रोफ़ाइल हटाएँ|إزالة الملف الشخصي
All versions|सभी संस्करण|كل الإصدارات
Profile settings|प्रोफ़ाइल सेटिंग्स|إعدادات الملف الشخصي
Choose artwork|चित्र चुनें|اختيار صورة
New profile|नई प्रोफ़ाइल|ملف شخصي جديد
Reload|फिर लोड करें|إعادة التحميل
Favorites|पसंदीदा|المفضلة
Favorites first|पसंदीदा पहले|المفضلة أولًا
Grid view|ग्रिड दृश्य|عرض الشبكة
List view|सूची दृश्य|عرض القائمة
Sort profiles|प्रोफ़ाइल क्रम|ترتيب الملفات
Import profile|प्रोफ़ाइल आयात करें|استيراد ملف شخصي
Import modpack|मॉडपैक आयात करें|استيراد حزمة تعديلات
minimize|छोटा करें|تصغير
maximize|बड़ा करें|تكبير
close|बंद करें|إغلاق
Create an offline profile|ऑफ़लाइन प्रोफ़ाइल बनाएँ|إنشاء ملف شخصي محلي
Create offline profile|ऑफ़लाइन प्रोफ़ाइल बनाएँ|إنشاء الملف المحلي
Creating…|बनाई जा रही है…|جارٍ الإنشاء…
Continue|जारी रखें|متابعة
Your setup|आपका सेटअप|إعدادك
Mod loader|मॉड लोडर|محمّل التعديلات
Profile creation steps|प्रोफ़ाइल बनाने के चरण|خطوات إنشاء الملف
A place for your next adventure|आपके अगले रोमांच की जगह|مكان لمغامرتك القادمة
Local player name|स्थानीय खिलाड़ी का नाम|اسم اللاعب المحلي
Survival with friends|दोस्तों के साथ सर्वाइवल|البقاء مع الأصدقاء
3–16 letters, numbers or underscores|3–16 अक्षर, अंक या अंडरस्कोर|من 3 إلى 16 حرفًا أو رقمًا أو شرطة سفلية
Pick your Minecraft version|अपना Minecraft संस्करण चुनें|اختر إصدار Minecraft
Cached catalog|सहेजा हुआ कैटलॉग|الفهرس المحفوظ
Search versions…|संस्करण खोजें…|ابحث عن إصدار…
Releases|रिलीज़|الإصدارات المستقرة
Snapshots|स्नैपशॉट|الإصدارات التجريبية
Opening Minecraft’s catalog…|Minecraft का कैटलॉग खुल रहा है…|جارٍ فتح فهرس Minecraft…
The catalog could not open|कैटलॉग नहीं खुल सका|تعذر فتح الفهرس
Latest release|नवीनतम रिलीज़|أحدث إصدار مستقر
Latest snapshot|नवीनतम स्नैपशॉट|أحدث إصدار تجريبي
No matching versions|कोई मेल खाता संस्करण नहीं|لا توجد إصدارات مطابقة
Try a different search or category.|अलग खोज या श्रेणी आज़माएँ।|جرّب بحثًا أو فئة أخرى.
Choose the foundation|बुनियाद चुनें|اختر الأساس
Reset language and size|भाषा और आकार रीसेट करें|إعادة ضبط اللغة والحجم`;
const catalog:Record<string,readonly[string,string]>=Object.fromEntries(rows.split('\n').map(row=>{const[key,hi,ar]=row.split('|');return[key,[hi,ar]as const];}));
export function translated(text:string,locale:LauncherLocale){if(locale==='en')return text;const entry=catalog[text];return entry?.[locale==='hi'?0:1]??text;}
export function translatedKeys(){return Object.keys(catalog);}
