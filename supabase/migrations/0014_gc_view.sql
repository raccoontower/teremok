-- Экран объектов для управляющей компании (роль gc, /gc-sites).
--
-- Заметки по объекту GC видит все (решение владельца 05.12.2026: «GC платит —
-- пусть видит»), флага видимости у заметок нет.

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
