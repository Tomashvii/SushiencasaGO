-- Endurecimiento de seguridad (revisión del 5 dic 2026)

-- 1) La API pública no necesita TRUNCATE, TRIGGER ni REFERENCES. TRUNCATE además ignora el RLS.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

-- 2) Límite de solicitudes por IP y por teléfono para las Edge Functions (evita pedidos basura,
--    adivinar cupones a fuerza bruta y agotar la cuota gratuita de openrouteservice).
create table if not exists public.limites_solicitudes (
  clave text not null,
  ventana timestamptz not null,
  conteo int not null default 1,
  primary key (clave, ventana)
);
alter table public.limites_solicitudes enable row level security;
revoke all on public.limites_solicitudes from anon, authenticated;
grant all on public.limites_solicitudes to service_role;

-- Devuelve true si la solicitud entra en el cupo (p_maximo por cada p_segundos).
create or replace function public.permitir_solicitud(p_clave text, p_maximo int, p_segundos int)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  inicio timestamptz := to_timestamp(floor(extract(epoch from now()) / p_segundos) * p_segundos);
  actual int;
begin
  insert into public.limites_solicitudes as l (clave, ventana) values (p_clave, inicio)
  on conflict (clave, ventana) do update set conteo = l.conteo + 1
  returning conteo into actual;
  -- Limpieza ocasional de ventanas viejas
  if random() < 0.02 then
    delete from public.limites_solicitudes where ventana < now() - interval '1 day';
  end if;
  return actual <= p_maximo;
end $$;
revoke execute on function public.permitir_solicitud(text, int, int) from public, anon, authenticated;
grant execute on function public.permitir_solicitud(text, int, int) to service_role;

-- 3) Devolver el uso de un cupón si el pedido no se pudo guardar.
create or replace function public.devolver_cupon(p_codigo text)
returns void language sql security definer set search_path = ''
as $$
  update public.cupones set usos = greatest(usos - 1, 0) where codigo = upper(p_codigo);
$$;
revoke execute on function public.devolver_cupon(text) from public, anon, authenticated;
grant execute on function public.devolver_cupon(text) to service_role;

-- 4) Fotos del menú: solo imágenes y máximo 5 MB.
update storage.buckets
   set file_size_limit = 5 * 1024 * 1024,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
 where id = 'menu';
