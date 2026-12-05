-- Permisos explícitos de la API (el proyecto no expone tablas nuevas automáticamente)
-- y políticas de escritura separadas por acción para no duplicar la de lectura.

grant select on public.categorias, public.productos, public.adiciones, public.producto_adiciones,
  public.config_domicilio, public.tarifa_rangos, public.tarifa_franjas, public.festivos
  to anon, authenticated;

grant insert, update, delete on public.categorias, public.productos, public.adiciones,
  public.producto_adiciones, public.tarifa_rangos, public.tarifa_franjas, public.festivos
  to authenticated;
grant update on public.config_domicilio to authenticated;
grant select, insert, update, delete on public.cupones, public.perfiles to authenticated;
grant select on public.pedidos, public.pedido_items, public.pedido_item_adiciones to authenticated;
grant update (estado) on public.pedidos to authenticated;
grant select on public.metricas_ventas_diarias, public.metricas_productos, public.metricas_cupones to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function public.usar_cupon(text) to service_role;

-- Reemplazar las políticas "for all" del admin por políticas de escritura
do $$
declare t text;
begin
  foreach t in array array['categorias', 'productos', 'adiciones', 'producto_adiciones',
                           'tarifa_rangos', 'tarifa_franjas', 'festivos'] loop
    execute format('drop policy if exists %I on public.%I', 'admin ' || t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select privado.es_admin()))', 'admin crea ' || t, t);
    execute format('create policy %I on public.%I for update to authenticated using ((select privado.es_admin())) with check ((select privado.es_admin()))', 'admin edita ' || t, t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select privado.es_admin()))', 'admin borra ' || t, t);
  end loop;
end $$;
drop policy if exists "admin rangos" on public.tarifa_rangos;
drop policy if exists "admin franjas" on public.tarifa_franjas;

drop policy if exists "admin gestiona perfiles" on public.perfiles;
create policy "admin crea perfiles" on public.perfiles for insert to authenticated with check ((select privado.es_admin()));
create policy "admin edita perfiles" on public.perfiles for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));
create policy "admin borra perfiles" on public.perfiles for delete to authenticated using ((select privado.es_admin()));
