-- Экран объектов для управляющей компании (роль gc, /gc-sites).
--
-- Заметки по объекту пишутся для себя: цены работникам, «Саня сказал что
-- заплатит», траты на бензин. Показывать их GC целиком нельзя, поэтому у
-- заметки флаг «видно GC». По умолчанию — скрыто, в том числе у всех старых:
-- владелец сам отмечает, что можно показать.
alter table site_notes add column if not exists gc_visible boolean not null default false;
comment on column site_notes.gc_visible is 'Заметку видит управляющая компания на /gc-sites';

-- Внутренние «объекты»-корзины (Battery Site — машина и дорога, New mw 13 hr —
-- почасовая MW) по схеме от настоящих площадок не отличить: нет ни
-- подрядчика, ни признака. Отдельный флаг, владелец переключает в шторке статуса.
alter table sites add column if not exists gc_hidden boolean not null default false;
comment on column sites.gc_hidden is 'Объект не показывается управляющей компании';

update sites set gc_hidden = true where id in (
  '517edd36-3fba-4e03-81ea-ea3b39a4cb67',   -- Battery Site
  '04b4a4c6-9249-4b5b-8302-855e89b0cfba'    -- New mw 13 hr
);
-- Новых таблиц нет — GRANT не нужен (колонки наследуют права таблицы).
