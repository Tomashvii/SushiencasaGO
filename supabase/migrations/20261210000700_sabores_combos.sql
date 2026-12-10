-- Sabores en los combos (como en Rappi): cada combo tiene grupos del tipo
-- "Elige 1 rollo special" o "Elige 2 rollos classic". Las opciones de un grupo son
-- los productos visibles de la categoría que el grupo indica, sin costo adicional.

create table if not exists public.producto_grupos (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos (id) on delete cascade,
  nombre text not null,
  categoria_id uuid not null references public.categorias (id),
  cantidad int not null check (cantidad between 1 and 10),
  orden int not null default 0
);
create index if not exists producto_grupos_producto_idx on public.producto_grupos (producto_id);
create index if not exists producto_grupos_categoria_idx on public.producto_grupos (categoria_id);

alter table public.producto_grupos enable row level security;
create policy "grupos publicos" on public.producto_grupos for select to anon, authenticated using (true);
create policy "admin crea producto_grupos" on public.producto_grupos for insert to authenticated with check ((select privado.es_admin()));
create policy "admin edita producto_grupos" on public.producto_grupos for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));
create policy "admin borra producto_grupos" on public.producto_grupos for delete to authenticated using ((select privado.es_admin()));
grant select on public.producto_grupos to anon, authenticated;
grant insert, update, delete on public.producto_grupos to authenticated;
grant all on public.producto_grupos to service_role;

-- Sabores elegidos en cada línea del pedido: [{"grupo": "...", "nombre": "Dragón Roll", "cantidad": 1}, ...]
alter table public.pedido_items add column if not exists sabores jsonb not null default '[]'::jsonb;

-- Grupos de los combos de la carta 2026
insert into public.producto_grupos (producto_id, nombre, categoria_id, cantidad, orden)
select p.id, g.nombre, c.id, g.cantidad, g.orden
from (values
  ('Combo Personal',      'Elige tu rollo special',   'special-rolls', 1, 1),
  ('Combo Personal',      'Elige tu rollo classic',   'classic-rolls', 1, 2),
  ('Combo Pareja',        'Elige tu rollo special',   'special-rolls', 1, 1),
  ('Combo Pareja',        'Elige tus rollos classic', 'classic-rolls', 2, 2),
  ('Combo Compartir',     'Elige tus rollos special', 'special-rolls', 2, 1),
  ('Combo Compartir',     'Elige tus rollos classic', 'classic-rolls', 3, 2),
  ('Combo Familiar',      'Elige tus rollos special', 'special-rolls', 2, 1),
  ('Combo Familiar',      'Elige tus rollos classic', 'classic-rolls', 3, 2),
  ('Combo Mega Familiar', 'Elige tus rollos special', 'special-rolls', 2, 1),
  ('Combo Mega Familiar', 'Elige tus rollos classic', 'classic-rolls', 3, 2)
) as g (combo, nombre, slug, cantidad, orden)
join public.productos p on p.nombre = g.combo and not p.eliminado
join public.categorias c on c.slug = g.slug
where not exists (select 1 from public.producto_grupos x where x.producto_id = p.id);

-- La descripción ya no pide escribir los rollos en la nota
update public.productos set descripcion = replace(descripcion, ' Escribe en la nota cuáles quieres.', '')
where nombre like 'Combo %';
