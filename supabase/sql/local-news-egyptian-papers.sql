-- قسم «أخبار محلية» — تحويل المصدر إلى الصحف والجرائد المصرية.
--
-- نفّذه مرة واحدة في Supabase ← SQL Editor بعد نشر نسخة sync-news.mjs الجديدة:
--   1) يحدّث وصف القسم وملاحظته.
--   2) يحذف العناصر الآلية القديمة (slug يبدأ بـ rss-) التي كتبتها وكالات أجنبية،
--      فلا يبقى في «أخبار محلية» إلا الصحف المصرية والبوابة الرسمية للمحافظة.
--   3) لا يمسّ العناصر اليدوية (slug لا يبدأ بـ rss-) ولا تثبيت المدير.
--
-- آمن للتكرار: update/delete بشرط، ولا DDL. العناصر المصرية الجديدة يكتبها
-- sync-news.mjs في جولته التالية (كل ٥ دقائق) من: اليوم السابع (عاجل/محافظات/
-- تقارير مصرية)، الشروق، مصراوي، صدى البلد، الدستور، فيتو — مع الصورة واسم
-- المصدر ورابط الخبر. وأهم خبرين جديدين في كل جولة يُعلَمان breaking ليصلهما
-- إشعار التطبيق (WatchWorker) مرة واحدة لكل خبر.

update public.sections
   set subtitle      = 'أحدث أخبار مصر من الصحف والجرائد المصرية: اليوم السابع، الشروق، مصراوي، صدى البلد، الدستور، فيتو — مع صورة الخبر واسم المصدر',
       note          = 'يملؤه .github/scripts/sync-news.mjs آليًا من خلاصات الصحف المصرية: اليوم السابع، الشروق، مصراوي، صدى البلد، الدستور، فيتو، ومن البوابة الرسمية kfs.gov.eg. البطاقة عنوان وملخّص قصير وصورة ورابط للمصدر، لا متن منقول. العناصر الآلية يبدأ slug بالبادئة rss-؛ العناصر اليدوية لا يمسّها المزامن.',
       notify_default = true,
       allow_breaking = true
 where id = 'local_news';

delete from public.items
 where section_id = 'local_news'
   and slug like 'rss-%'
   and coalesce(source_name, '') not in (
     'اليوم السابع',
     'الشروق',
     'مصراوي',
     'صدى البلد',
     'الدستور',
     'فيتو',
     'البوابة الرسمية لمحافظة كفر الشيخ',
     'NewsAPI (كفر الشيخ)'
   );

-- فحص: القسم بعد التحديث، وعدد العناصر الآلية الباقية.
select id, title, subtitle, notify_default, allow_breaking
  from public.sections
 where id = 'local_news';

select source_name, count(*) as عناصر
  from public.items
 where section_id = 'local_news' and slug like 'rss-%'
 group by source_name
 order by عناصر desc;
