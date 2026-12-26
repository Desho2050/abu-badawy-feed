-- قسم «حاسبة المواريث»: توسيعُ قيد التخطيط ليقبل 'mirath' ثم صفُّ القسم بلا تغذية.
--
-- ⛔ لا تُشغّل هذا من اللوحة: drop constraint يُفعِّل حرّاسَ اللوحة التدميريةَ فيُبطل
--    التشغيل بصمت. شغّله في Supabase ← SQL Editor ← الصق ← Run (مشروع DeshoStore)،
--    ثم اقرأ آخر سطرين من الناتج.
--
-- لماذا صفٌّ أصلًا؟ لأن درجَ الأقسام يُقرأ من index.json الذي يطبعه publish.mjs من جدول
-- sections؛ فبلا هذا الصفّ لا يظهر القسم في الدرج لمن عنده اتصال، وإن كان الرابط العميق
-- abubadawy://section/inheritance يفتحه من DEFAULT_SECTIONS في التطبيق.
--
-- القيد يُوسَّع بإلحاق 'mirath' بالقائمة الحيّة دون نسخ قائمةٍ جاهزة (حتى لا يُسقط ما
-- أضافته القاعدة لاحقًا)، فإن كان مقبولًا أصلًا خرج بملاحظة. آمن للتكرار.
-- ترتيب التشغيل: نفّذ هذا الملف أولًا ثم أعد نشر index.json من اللوحة (أو انتظر الجدولة).
--
-- القسم محليٌّ بالكامل: source_kind='inline' وfeed_url فارغ، فلا عناصرَ له في items.
-- والحاسبة نفسها في التطبيق (domain/Inheritance.kt + ui/section/InheritanceViews.kt).

begin;

do $$
declare
  live_def  text;
  new_def   text;
  n_bracket integer;
begin
  select pg_get_constraintdef(oid) into live_def
    from pg_constraint
   where conrelid = 'public.sections'::regclass
     and conname  = 'sections_layout_check';

  if live_def is null then
    raise notice 'NOTICE: لا قيدَ sections_layout_check على public.sections — لا توسيعَ مطلوبًا.';
    return;
  end if;

  if position('mirath' in live_def) > 0 then
    raise notice 'NOTICE: القيدُ يقبل mirath بالفعل — لا تغيير.';
    return;
  end if;

  n_bracket := length(live_def) - length(replace(live_def, ']', ''));
  if n_bracket <> 1 then
    raise warning 'WARNING: تعريفُ القيد ليس قائمةً واحدة (عدد «]» = %) — لا توسيع آليًا.', n_bracket;
    raise warning 'WARNING: التعريف الحي: %', live_def;
    raise exception 'QUIT: لم يُلغَ شيء ولم يُضَف شيء.';
  end if;

  new_def := replace(live_def, ']', ', ''mirath''::text]');

  execute 'alter table public.sections drop constraint sections_layout_check';
  execute 'alter table public.sections add constraint sections_layout_check ' || new_def;

  raise notice 'NOTICE: وُسِّع القيد بإلحاق mirath بالقائمة الحيّة.';
end $$;

-- القسم: ترتيبه 76 بعد آلة الحاسبة (75)، بلا ملف تغذية ولا عناصر ولا معاينة رئيسية ولا إشعار.
insert into public.sections
  (id, title, subtitle, icon, layout, source_kind, feed_url, sort_order, enabled,
   show_on_home, notify_default, allow_breaking, items_source, note)
values
  ('inheritance', 'حاسبة المواريث',
   'قسمة التركة على المذهب الحنفي المعمول به في مصر، بحساب الفروض والعصبة والعول والرد والحجب، مع تنبيه أن النتيجة استرشادية وليست فتوى',
   'mirath', 'mirath', 'inline', null, 76,
   true, false, false, false, 'admin',
   'قسمٌ محليٌّ بالكامل: لا عناصرَ له في هذا الجدول ولا ملفَ تغذية، ومصدرُه inline ليظلّ خارج '
   || 'مسار نشر العناصر. الحسابُ داخل التطبيق على جهاز المستخدم وحده بلا إنترنت '
   || '(domain/Inheritance.kt وui/section/InheritanceViews.kt)، والمذهبُ معلَنٌ مع كل نتيجة '
   || 'ونصُّ التنبيه يظهر أسفلها دائمًا. لا تضف عنصرًا هنا فلن يُنشر، ولا فعّل الإشعار أو '
   || 'المعاينة الرئيسية: لا جديدَ فيه يُنبَّه عليه.')
on conflict (id) do update
  set title          = excluded.title,
      subtitle       = excluded.subtitle,
      icon           = excluded.icon,
      layout         = excluded.layout,
      source_kind    = excluded.source_kind,
      feed_url       = excluded.feed_url,
      sort_order     = excluded.sort_order,
      enabled        = excluded.enabled,
      show_on_home   = excluded.show_on_home,
      notify_default = excluded.notify_default,
      allow_breaking = excluded.allow_breaking,
      items_source   = excluded.items_source,
      note           = excluded.note;

select pg_notify('pgrst', 'reload schema');

commit;

-- تدقيق (قراءة فقط).
do $$
declare
  layout_def text;
  sec        public.sections%rowtype;
begin
  select pg_get_constraintdef(oid) into layout_def
    from pg_constraint where conname = 'sections_layout_check';
  select * into sec from public.sections where id = 'inheritance';

  if layout_def ilike '%mirath%' then
    raise notice 'NOTICE: القيد يقبل mirath الآن.';
  else
    raise warning 'WARNING: القيد لا يقبل mirath بعد — التعريف: %', coalesce(layout_def, 'لا قيد');
  end if;

  if sec.id is null then
    raise warning 'WARNING: لا صفّ inheritance في sections — لن يظهر القسم في الدرج.';
  else
    raise notice 'NOTICE: القسم جاهز: layout=%, kind=%, sort=%، رئيسية=%， تنبيه=%',
      sec.layout, sec.source_kind, sec.sort_order, sec.show_on_home, sec.notify_default;
  end if;
end $$;

select s.id, s.title, s.layout, s.icon, s.source_kind, s.feed_url, s.sort_order,
       s.enabled, s.show_on_home, s.notify_default, s.allow_breaking
  from public.sections s
 where s.id = 'inheritance';
