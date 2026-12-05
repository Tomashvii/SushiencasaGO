-- Esquema inicial de Sushi en Casa GO
-- Precios en pesos colombianos (enteros). Horas en America/Bogota.

create type public.rol_usuario as enum ('cocina', 'admin');
create type public.estado_pedido as enum ('nuevo', 'en_preparacion', 'listo', 'entregado', 'cancelado');
create type public.tipo_adicion as enum ('extra', 'salsa');
create type public.tipo_cupon as enum ('porcentaje', 'fijo');

-- Usuarios internos (cocina y administrador). El cliente no tiene cuenta.
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '',
  rol public.rol_usuario not null,
  creado_en timestamptz not null default now()
);

create or replace function public.rol_actual()
returns public.rol_usuario
language sql stable security definer set search_path = ''
as $$ select rol from public.perfiles where id = (select auth.uid()) $$;

create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select rol = 'admin' from public.perfiles where id = (select auth.uid())), false) $$;

create or replace function public.es_personal()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.perfiles where id = (select auth.uid())) $$;

-- Catálogo -------------------------------------------------------------------
create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  slug text not null unique,
  orden int not null default 0,
  visible boolean not null default true
);

create table public.productos (
  id uuid primary key default gen_random_uuid(),
  categoria_id uuid not null references public.categorias (id),
  nombre text not null,
  descripcion text not null default '',
  precio int not null check (precio >= 0),
  foto_url text,
  visible boolean not null default true,
  eliminado boolean not null default false,
  orden int not null default 0,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index productos_categoria_idx on public.productos (categoria_id);

create table public.adiciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text not null default '',
  tipo public.tipo_adicion not null,
  precio int not null default 0 check (precio >= 0),
  foto_url text,
  visible boolean not null default true,
  eliminado boolean not null default false,
  orden int not null default 0
);

create table public.producto_adiciones (
  producto_id uuid not null references public.productos (id) on delete cascade,
  adicion_id uuid not null references public.adiciones (id) on delete cascade,
  primary key (producto_id, adicion_id)
);
create index producto_adiciones_adicion_idx on public.producto_adiciones (adicion_id);

create table public.cupones (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo = upper(codigo)),
  descripcion text not null default '',
  tipo public.tipo_cupon not null,
  valor int not null check (valor > 0),
  vigente_desde timestamptz,
  vigente_hasta timestamptz,
  usos_maximos int check (usos_maximos is null or usos_maximos > 0),
  usos int not null default 0,
  activo boolean not null default true,
  incluye_domicilio boolean not null default false,
  creado_en timestamptz not null default now()
);

-- Domicilio ------------------------------------------------------------------
create table public.config_domicilio (
  id int primary key default 1 check (id = 1),
  nombre_negocio text not null default 'Sushi en Casa',
  whatsapp_numero text not null default '573185852545',
  origen_direccion text not null default '',
  origen_lat double precision not null,
  origen_lng double precision not null,
  cobertura jsonb,
  tarifa_minima int not null default 0,
  tarifa_maxima int not null default 0, -- 0 = sin tope
  redondeo int not null default 500,
  valor_km_adicional int not null default 1000,
  factor_haversine numeric(4, 2) not null default 1.35,
  minutos_por_km numeric(4, 2) not null default 3,
  minutos_preparacion int not null default 20,
  recargo_manual_activo boolean not null default false,
  recargo_manual_nombre text not null default 'Lluvia',
  recargo_manual_multiplicador numeric(4, 2) not null default 1.15,
  recargo_manual_factor_tiempo numeric(4, 2) not null default 1.3,
  recargo_manual_hasta timestamptz,
  actualizado_en timestamptz not null default now()
);

create table public.tarifa_rangos (
  id uuid primary key default gen_random_uuid(),
  km_desde numeric(6, 2) not null check (km_desde >= 0),
  km_hasta numeric(6, 2) check (km_hasta is null or km_hasta > km_desde),
  tarifa int not null check (tarifa >= 0)
);

create table public.tarifa_franjas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  dias int[] not null default '{}', -- 0 = domingo ... 6 = sábado
  incluye_festivos boolean not null default false,
  hora_inicio time not null,
  hora_fin time not null,
  multiplicador numeric(4, 2) not null default 1 check (multiplicador >= 1),
  factor_tiempo numeric(4, 2) not null default 1 check (factor_tiempo >= 1),
  activa boolean not null default true
);

create table public.festivos (
  fecha date primary key,
  nombre text not null default ''
);

create table public.distancias_cache (
  clave text primary key,
  km numeric(8, 2) not null,
  minutos numeric(8, 2) not null,
  creado_en timestamptz not null default now()
);

-- Pedidos --------------------------------------------------------------------
create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity (start with 1001) unique,
  cliente_nombre text not null,
  cliente_telefono text not null,
  direccion text not null,
  direccion_detalle text,
  observaciones text,
  lat double precision not null,
  lng double precision not null,
  subtotal int not null,
  descuento int not null default 0,
  cupon_codigo text,
  domicilio_km numeric(6, 2) not null,
  domicilio_minutos int not null,
  fuente_distancia text not null,
  tarifa_base int not null,
  franja text not null,
  multiplicador numeric(4, 2) not null,
  domicilio_total int not null,
  total int not null,
  tiempo_estimado_min int not null,
  estado public.estado_pedido not null default 'nuevo',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index pedidos_creado_idx on public.pedidos (creado_en desc);
create index pedidos_estado_idx on public.pedidos (estado);

create table public.pedido_items (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos (id) on delete cascade,
  producto_id uuid references public.productos (id),
  nombre text not null,
  precio_unitario int not null,
  cantidad int not null check (cantidad > 0),
  nota text,
  subtotal int not null
);
create index pedido_items_pedido_idx on public.pedido_items (pedido_id);
create index pedido_items_producto_idx on public.pedido_items (producto_id);

create table public.pedido_item_adiciones (
  id uuid primary key default gen_random_uuid(),
  pedido_item_id uuid not null references public.pedido_items (id) on delete cascade,
  adicion_id uuid references public.adiciones (id),
  nombre text not null,
  tipo public.tipo_adicion not null,
  precio int not null,
  cantidad int not null default 1
);
create index pedido_item_adiciones_item_idx on public.pedido_item_adiciones (pedido_item_id);
create index pedido_item_adiciones_adicion_idx on public.pedido_item_adiciones (adicion_id);

-- Marca de actualización
create or replace function public.tocar_actualizado()
returns trigger language plpgsql set search_path = ''
as $$ begin new.actualizado_en = now(); return new; end $$;

create trigger productos_actualizado before update on public.productos
  for each row execute function public.tocar_actualizado();
create trigger pedidos_actualizado before update on public.pedidos
  for each row execute function public.tocar_actualizado();
create trigger config_actualizado before update on public.config_domicilio
  for each row execute function public.tocar_actualizado();

-- Seguridad (RLS) ------------------------------------------------------------
alter table public.perfiles enable row level security;
alter table public.categorias enable row level security;
alter table public.productos enable row level security;
alter table public.adiciones enable row level security;
alter table public.producto_adiciones enable row level security;
alter table public.cupones enable row level security;
alter table public.config_domicilio enable row level security;
alter table public.tarifa_rangos enable row level security;
alter table public.tarifa_franjas enable row level security;
alter table public.festivos enable row level security;
alter table public.distancias_cache enable row level security;
alter table public.pedidos enable row level security;
alter table public.pedido_items enable row level security;
alter table public.pedido_item_adiciones enable row level security;

-- perfiles
create policy "ver mi perfil o admin" on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or (select public.es_admin()));
create policy "admin gestiona perfiles" on public.perfiles for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- catálogo: lectura pública de lo visible; el admin ve y edita todo
create policy "catalogo publico" on public.categorias for select to anon, authenticated
  using (visible or (select public.es_admin()));
create policy "admin categorias" on public.categorias for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "productos publicos" on public.productos for select to anon, authenticated
  using ((visible and not eliminado) or (select public.es_personal()));
create policy "admin productos" on public.productos for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "adiciones publicas" on public.adiciones for select to anon, authenticated
  using ((visible and not eliminado) or (select public.es_personal()));
create policy "admin adiciones" on public.adiciones for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "producto_adiciones publicas" on public.producto_adiciones for select to anon, authenticated
  using (true);
create policy "admin producto_adiciones" on public.producto_adiciones for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- cupones: solo el admin (el cliente los valida por la función de servidor)
create policy "admin cupones" on public.cupones for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- tarifas: lectura pública (transparencia), escritura del admin
create policy "config publica" on public.config_domicilio for select to anon, authenticated using (true);
create policy "admin config" on public.config_domicilio for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "rangos publicos" on public.tarifa_rangos for select to anon, authenticated using (true);
create policy "admin rangos" on public.tarifa_rangos for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "franjas publicas" on public.tarifa_franjas for select to anon, authenticated using (true);
create policy "admin franjas" on public.tarifa_franjas for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "festivos publicos" on public.festivos for select to anon, authenticated using (true);
create policy "admin festivos" on public.festivos for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- distancias_cache: sin políticas, solo la función de servidor (service role)

-- pedidos: los crea la función de servidor; cocina y admin los ven y cambian el estado
create policy "personal ve pedidos" on public.pedidos for select to authenticated
  using ((select public.es_personal()));
create policy "personal actualiza pedidos" on public.pedidos for update to authenticated
  using ((select public.es_personal())) with check ((select public.es_personal()));

create policy "personal ve items" on public.pedido_items for select to authenticated
  using ((select public.es_personal()));
create policy "personal ve adiciones de items" on public.pedido_item_adiciones for select to authenticated
  using ((select public.es_personal()));

-- La cocina solo puede cambiar el estado; el resto del pedido queda congelado.
revoke update on public.pedidos from authenticated;
grant update (estado) on public.pedidos to authenticated;

-- Tiempo real para la tablet de cocina
alter publication supabase_realtime add table public.pedidos;

-- Cupón: incremento atómico de usos (lo llama la función de servidor)
create or replace function public.usar_cupon(p_codigo text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare filas int;
begin
  update public.cupones set usos = usos + 1
   where codigo = upper(p_codigo) and activo
     and (usos_maximos is null or usos < usos_maximos);
  get diagnostics filas = row_count;
  return filas = 1;
end $$;
revoke execute on function public.usar_cupon(text) from public, anon, authenticated;

-- Métricas (solo personal: las vistas respetan el RLS de pedidos) ------------
create view public.metricas_ventas_diarias with (security_invoker = true) as
select (creado_en at time zone 'America/Bogota')::date as dia,
       count(*)::int as pedidos,
       sum(total)::int as ventas,
       round(avg(total))::int as ticket_promedio,
       sum(domicilio_total)::int as domicilios,
       sum(domicilio_total - tarifa_base) filter (where multiplicador > 1)::int as recargo_hora_pico,
       count(*) filter (where cupon_codigo is not null)::int as pedidos_con_cupon,
       sum(descuento)::int as descuentos
  from public.pedidos
 where estado <> 'cancelado'
 group by 1;

create view public.metricas_productos with (security_invoker = true) as
select i.producto_id, i.nombre,
       (p.creado_en at time zone 'America/Bogota')::date as dia,
       sum(i.cantidad)::int as unidades,
       sum(i.subtotal)::int as ventas
  from public.pedido_items i
  join public.pedidos p on p.id = i.pedido_id
 where p.estado <> 'cancelado'
 group by 1, 2, 3;

create view public.metricas_cupones with (security_invoker = true) as
select cupon_codigo, (creado_en at time zone 'America/Bogota')::date as dia,
       count(*)::int as usos, sum(descuento)::int as descuento_total
  from public.pedidos
 where cupon_codigo is not null and estado <> 'cancelado'
 group by 1, 2;

-- Fotos del menú (Storage): lectura pública, escritura del admin -------------
insert into storage.buckets (id, name, public) values ('menu', 'menu', true)
  on conflict (id) do nothing;
create policy "admin sube fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu' and (select public.es_admin()));
create policy "admin edita fotos" on storage.objects for update to authenticated
  using (bucket_id = 'menu' and (select public.es_admin()));
create policy "admin borra fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'menu' and (select public.es_admin()));
