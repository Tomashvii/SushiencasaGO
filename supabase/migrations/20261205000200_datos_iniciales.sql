-- Datos iniciales: carta 2026 y valores de EJEMPLO para el domicilio.
-- Zona, origen, tarifas y franjas se ajustan desde el panel de administrador.

insert into public.categorias (nombre, slug, orden) values
  ('Entradas', 'entradas', 1),
  ('Ceviches', 'ceviches', 2),
  ('Poke bowls', 'poke-bowls', 3),
  ('Premium rolls', 'premium-rolls', 4),
  ('Special rolls', 'special-rolls', 5),
  ('Classic rolls', 'classic-rolls', 6),
  ('Combos', 'combos', 7),
  ('Bebidas', 'bebidas', 8);

with c as (select id, slug from public.categorias)
insert into public.productos (categoria_id, nombre, descripcion, precio, foto_url, orden)
select c.id, p.nombre, p.descripcion, p.precio, p.foto, p.orden
from (values
  ('entradas', 'Edamame', '60 g de arvejas japonesas preparadas al vapor.', 12000, '/menu/edamame.webp', 1),
  ('entradas', 'Spring Rolls', '(4u) Rollos vietnamitas vegetarianos (zanahoria, col, fideos de arroz) con salsa agridulce.', 16000, '/menu/spring-rolls.webp', 2),
  ('entradas', 'Gyozas', '(4u) Empanadas japonesas rellenas de camarón, al vapor o fritas.', 16000, '/menu/gyozas.webp', 3),
  ('ceviches', 'Ceviche Aguacatado', 'Camarón, tilapia, cebolla morada, maíz, aguacate, cilantro y leche de tigre. Acompañado de platanitos.', 23000, '/menu/ceviche-aguacatado.webp', 1),
  ('ceviches', 'Ceviche Colombiano', 'Camarón, tilapia, cebolla morada, cilantro, limón y salsa de tomate. Acompañado de platanitos.', 23000, '/menu/ceviche-colombiano.webp', 2),
  ('ceviches', 'Ceviche Costeño', 'Camarón, tilapia, cebolla morada, cilantro, plátano maduro, sour cream y leche de tigre. Acompañado de platanitos.', 23000, '/menu/ceviche-costeno.webp', 3),
  ('ceviches', 'Ceviche Peruano', 'Camarón, tilapia, cebolla morada, maíz, aguacate, cilantro y leche de tigre. Acompañado de platanitos.', 23000, '/menu/ceviche-peruano.webp', 4),
  ('poke-bowls', 'Poke De la Casa', 'Salmón o atún, zanahoria, pepino cohombro, edamames, mango y salsa de aguacate.', 27000, '/menu/poke-de-la-casa.webp', 1),
  ('poke-bowls', 'Poke Acevichado', 'Tilapia apanada, ceviche peruano de camarón, aguacate, edamames, maíz tierno y salsa acevichada.', 29000, '/menu/poke-acevichado.webp', 2),
  ('premium-rolls', 'Sushi & Ceviche', '(10u) Camarón apanado, ceviche peruano de tilapia, aguacate y queso crema.', 40000, '/menu/sushi-ceviche.webp', 1),
  ('premium-rolls', 'Ojo de Tigre', '(10u) Salmón, palmito, atún apanado, masago y queso crema, cubierto con ajonjolí.', 30000, '/menu/ojo-de-tigre.webp', 2),
  ('special-rolls', 'Dinamita Roll', '(10u) Tilapia apanada, aguacate y queso crema, cubierto con ajonjolí, salsa dinamita y cilantro.', 27000, '/menu/dinamita-roll.webp', 1),
  ('special-rolls', 'Dragón Roll', '(10u) Camarón apanado, bastones de plátano maduro, aguacate y queso crema, cubierto con mango y mayonesa de sriracha (picante).', 27000, '/menu/dragon-roll.webp', 2),
  ('special-rolls', 'Al Panko', '(10u) Tempura de camarón, aguacate, queso crema y cilantro, apanado al panko.', 27000, '/menu/al-panko.webp', 3),
  ('special-rolls', 'Acevichado Roll', '(10u) Camarón apanado, aguacate y queso crema, cubierto con sashimi de tilapia, salsa acevichada y cilantro.', 27000, '/menu/acevichado-roll.webp', 4),
  ('classic-rolls', 'Tommy Roll', '(10u) Tuna, mango, zanahoria apanada, aguacate, queso crema y ajonjolí.', 20000, '/menu/tommy-roll.webp', 1),
  ('classic-rolls', 'Tropic Maki', '(10u) Palmito, aguacate, zanahoria apanada y queso crema, cubierto con tiras de piña en almíbar y ajonjolí.', 20000, '/menu/tropic-maki.webp', 2),
  ('classic-rolls', 'Maduro Roll', '(10u) Tuna, aguacate, zanahoria apanada y queso crema, cubierto con tiras de plátano maduro y cilantro.', 20000, '/menu/maduro-roll.webp', 3),
  ('classic-rolls', 'Futo Maki', '(10u) Salmón, aguacate, pepino cohombro y queso crema.', 20000, '/menu/futo-maki.webp', 4),
  ('classic-rolls', 'California Roll', '(10u) Kanikama, pepino, aguacate y queso crema, cubierto con ajonjolí.', 20000, '/menu/california-roll.webp', 5),
  ('classic-rolls', 'Masago Roll', '(10u) Salmón, palmito, aguacate y queso crema, cubierto de masago.', 23000, '/menu/masago-roll.webp', 6),
  ('classic-rolls', 'Kanikama', '(10u) Salmón apanado, aguacate y queso crema, cubierto de kanikama.', 23000, '/menu/kanikama.webp', 7),
  ('classic-rolls', 'Tuna Roll', '(10u) Tilapia apanada, aguacate y queso crema, cubierto de sashimi de tuna, salsa acevichada y cilantro.', 23000, '/menu/tuna-roll.webp', 8),
  ('classic-rolls', 'Salmón Roll', '(10u) Palmito, aguacate y queso crema, cubierto de sashimi de salmón, ajonjolí y masago.', 23000, '/menu/salmon-roll.webp', 9),
  ('classic-rolls', 'Ninja Roll', '(10u) Palmito, salmón, aguacate y queso crema, cubierto con salsa dinamita.', 23000, '/menu/ninja-roll.webp', 10),
  ('classic-rolls', 'Aguacatado Roll', '(10u) Camarón apanado y queso crema, cubierto con tiras de aguacate, salsa acevichada y cilantro.', 23000, '/menu/aguacatado-roll.webp', 11),
  ('classic-rolls', 'Crunchy Roll', '(10u) Salmón, zanahoria apanada, aguacate y queso crema, apanado al panko.', 23000, '/menu/crunchy-roll.webp', 12),
  ('combos', 'Combo Personal', '1 rollo special + 1 rollo classic. Escribe en la nota cuáles quieres.', 35000, '/menu/combo-personal.webp', 1),
  ('combos', 'Combo Pareja', '1 rollo special + 2 rollos classic. Escribe en la nota cuáles quieres.', 47000, '/menu/combo-pareja.webp', 2),
  ('combos', 'Combo Compartir', '2 rollos special + 3 rollos classic + 2 spring rolls + 2 Hatsu.', 57000, '/menu/combo-compartir.webp', 3),
  ('combos', 'Combo Familiar', '2 rollos special + 3 rollos classic.', 75000, '/menu/combo-familiar.webp', 4),
  ('combos', 'Combo Mega Familiar', '2 rollos special + 3 rollos classic + 3 spring rolls + 3 Hatsu.', 99000, '/menu/combo-mega-familiar.webp', 5),
  ('bebidas', 'Agua', 'Botella de agua.', 5000, '/menu/agua.webp', 1),
  ('bebidas', 'Coronita', 'Cerveza Coronita.', 7000, '/menu/coronita.webp', 2),
  ('bebidas', 'Coca-Cola 250 ml', 'Lata de 250 ml.', 5000, '/menu/coca-cola.webp', 3),
  ('bebidas', 'Té Hatsu', 'Té Hatsu.', 7000, '/menu/te-hatsu.webp', 4)
) as p(cat, nombre, descripcion, precio, foto, orden)
join c on c.slug = p.cat;

insert into public.adiciones (nombre, descripcion, tipo, precio, foto_url, orden) values
  ('Spring Rolls (4u)', 'Rollos vietnamitas vegetarianos', 'extra', 16000, '/menu/spring-rolls.webp', 1),
  ('Gyozas (4u)', 'De camarón, al vapor o fritas', 'extra', 16000, '/menu/gyozas.webp', 2),
  ('Edamame', '60 g al vapor', 'extra', 12000, '/menu/edamame.webp', 3),
  ('Salsa de soya', 'Incluida', 'salsa', 0, null, 10),
  ('Salsa acevichada', '', 'salsa', 1500, null, 11),
  ('Salsa dinamita', '', 'salsa', 1500, null, 12),
  ('Mayonesa de sriracha', 'Picante', 'salsa', 1500, null, 13);

-- Adiciones y salsas disponibles en rolls, pokes y combos
insert into public.producto_adiciones (producto_id, adicion_id)
select p.id, a.id
  from public.productos p
  join public.categorias c on c.id = p.categoria_id
 cross join public.adiciones a
 where c.slug in ('premium-rolls', 'special-rolls', 'classic-rolls', 'poke-bowls', 'combos');

-- Origen: Carrera 7 con Calle 161 aprox. (pin del mapa de cobertura de la carta, POR CONFIRMAR).
-- Zona: aproximación al mapa "Nuestra Cobertura" (Calle 100 a Lijacá), POR CONFIRMAR con el negocio.
insert into public.config_domicilio (
  id, origen_direccion, origen_lat, origen_lng, cobertura,
  tarifa_minima, tarifa_maxima, redondeo, valor_km_adicional
) values (
  1, 'Carrera 7 con Calle 161, Bogotá (por confirmar)', 4.7425, -74.0268,
  '{"type":"Polygon","coordinates":[[[-74.0500,4.6840],[-74.0300,4.6900],[-74.0240,4.7050],[-74.0180,4.7200],[-74.0100,4.7350],[-74.0150,4.7520],[-74.0200,4.7700],[-74.0350,4.7820],[-74.0450,4.7800],[-74.0550,4.7700],[-74.0700,4.7600],[-74.0750,4.7350],[-74.0680,4.7200],[-74.0620,4.7050],[-74.0550,4.6920],[-74.0500,4.6840]]]}'::jsonb,
  3000, 15000, 500, 1000
);

insert into public.tarifa_rangos (km_desde, km_hasta, tarifa) values
  (0, 3, 3000),
  (3, 5, 5000),
  (5, 7, 7000),
  (7, 9, 9000);

insert into public.tarifa_franjas (nombre, dias, incluye_festivos, hora_inicio, hora_fin, multiplicador, factor_tiempo) values
  ('Almuerzo pico', '{1,2,3,4,5}', false, '12:00', '14:00', 1.25, 1.3),
  ('Noche pico', '{5,6}', false, '19:00', '21:30', 1.30, 1.5),
  ('Domingo y festivo', '{0}', true, '12:00', '20:00', 1.20, 1.1);

-- Festivos de Colombia (verificar cada año)
insert into public.festivos (fecha, nombre) values
  ('2026-12-08', 'Inmaculada Concepción'),
  ('2026-12-25', 'Navidad'),
  ('2027-01-01', 'Año Nuevo'),
  ('2027-01-11', 'Reyes Magos'),
  ('2027-03-22', 'San José'),
  ('2027-03-25', 'Jueves Santo'),
  ('2027-03-26', 'Viernes Santo'),
  ('2027-05-01', 'Día del Trabajo'),
  ('2027-05-10', 'Ascensión del Señor'),
  ('2027-05-31', 'Corpus Christi'),
  ('2027-06-07', 'Sagrado Corazón'),
  ('2027-07-05', 'San Pedro y San Pablo'),
  ('2027-07-20', 'Independencia'),
  ('2027-08-07', 'Batalla de Boyacá'),
  ('2027-08-16', 'Asunción de la Virgen'),
  ('2027-10-18', 'Día de la Raza'),
  ('2027-11-01', 'Todos los Santos'),
  ('2027-11-15', 'Independencia de Cartagena'),
  ('2027-12-08', 'Inmaculada Concepción'),
  ('2027-12-25', 'Navidad');

-- Cupones de ejemplo (los del mockup)
insert into public.cupones (codigo, descripcion, tipo, valor, vigente_hasta) values
  ('BIENVENIDA10', '10% de descuento en tu primer pedido', 'porcentaje', 10, '2027-01-31 23:59:59-05'),
  ('FINDE5000', '$5.000 de descuento', 'fijo', 5000, '2027-01-31 23:59:59-05');
