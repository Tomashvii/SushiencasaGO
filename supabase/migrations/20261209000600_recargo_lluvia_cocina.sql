-- La cocina (y el admin) prenden o apagan el recargo por lluvia desde la tablet.
-- Solo toca el interruptor y la hora de apagado: multiplicador, nombre y factor de tiempo
-- siguen siendo del admin. Las franjas de hora pico siguen siendo automáticas.
create or replace function public.cambiar_recargo_lluvia(p_activo boolean, p_horas int default 2)
returns table (recargo_manual_activo boolean, recargo_manual_hasta timestamptz)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not (select privado.es_personal()) then
    raise exception 'Tu usuario no puede cambiar el recargo' using errcode = '42501';
  end if;
  if p_activo and (p_horas is null or p_horas < 1 or p_horas > 12) then
    raise exception 'Elige entre 1 y 12 horas' using errcode = '22023';
  end if;
  return query
  update public.config_domicilio c
     set recargo_manual_activo = p_activo,
         recargo_manual_hasta = case when p_activo then now() + make_interval(hours => p_horas) else null end
   where c.id = 1
  returning c.recargo_manual_activo, c.recargo_manual_hasta;
end $$;

revoke execute on function public.cambiar_recargo_lluvia(boolean, int) from public, anon;
grant execute on function public.cambiar_recargo_lluvia(boolean, int) to authenticated;
