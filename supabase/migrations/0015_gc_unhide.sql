-- Владелец 05.12.2026, сразу после 0014: «пускай открыто будет» — Battery Site
-- и New mw 13 hr GC тоже видит. Флаг gc_hidden и переключатель остаются,
-- скрытых объектов нет. В проде уже выполнено вручную тем же запросом.
update sites set gc_hidden = false where id in (
  '517edd36-3fba-4e03-81ea-ea3b39a4cb67',   -- Battery Site
  '04b4a4c6-9249-4b5b-8302-855e89b0cfba'    -- New mw 13 hr
);
