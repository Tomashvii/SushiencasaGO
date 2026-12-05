-- Las funciones de rol solo las usan las políticas RLS: se sacan del esquema expuesto por la API.
create schema if not exists privado;
grant usage on schema privado to anon, authenticated;

alter function public.rol_actual() set schema privado;
alter function public.es_admin() set schema privado;
alter function public.es_personal() set schema privado;
