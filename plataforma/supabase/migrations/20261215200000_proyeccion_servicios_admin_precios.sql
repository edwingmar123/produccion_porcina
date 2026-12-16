-- Catálogo real, servicios, proyección del día, inventario real, precios solo admin.
-- Comercial vende sobre proyección; reserva al verificar.

-- ─── columnas snapshot servicio en líneas ───────────────────────────────────
alter table public.pedido_lineas
  add column if not exists servicio_codigo text,
  add column if not exists servicio_nombre text,
  add column if not exists servicio_precio_kg numeric(14,0) not null default 0,
  add column if not exists precio_carne_kg numeric(14,0);

alter table public.catalogo_cortes
  add column if not exists precio_updated_at timestamptz not null default now();

-- ─── catálogo real (reemplaza PLU de prueba) ────────────────────────────────
delete from public.catalogo_cortes where codigo_plu like 'PLU-%';

insert into public.catalogo_cortes (codigo_plu, nombre, unidad, precio, stock, reserved, updated_at, precio_updated_at) values
  ('1613','Brazo x kilo','KG',22000,0,0,now(),now()),
  ('1626','Cabeza de cerdo x kilo','KG',8000,0,0,now(),now()),
  ('1627','Cabeza de lomo x kilo','KG',18000,0,0,now(),now()),
  ('1202','Carne industrial x kilo','KG',14000,0,0,now(),now()),
  ('1614','Costilla con piel x kilo','KG',19000,0,0,now(),now()),
  ('1638','Costilla sin piel x kilo','KG',20000,0,0,now(),now()),
  ('1734','Costilla corriente sin piel x kilo en tiras','KG',19500,0,0,now(),now()),
  ('1737','Costilla corriente en tiras','KG',19000,0,0,now(),now()),
  ('1736','Recortes de costilla KILO','KG',12000,0,0,now(),now()),
  ('1200','Cuadrante x kilo','KG',16000,0,0,now(),now()),
  ('1624','Empella x kilo','KG',11000,0,0,now(),now()),
  ('1616','Espinazo x kilo','KG',10000,0,0,now(),now()),
  ('1622','Hueso blanco x kilo','KG',5000,0,0,now(),now()),
  ('1611','Lomo x kilo','KG',26000,0,0,now(),now()),
  ('1209','Ossobuco x kilo','KG',17000,0,0,now(),now()),
  ('1732','Recorte de papada','KG',9000,0,0,now(),now()),
  ('1617','Papada','KG',13000,0,0,now(),now()),
  ('1620','Pezuña cerdo x unidad','UND',2500,0,0,now(),now()),
  ('1612','Pierna – Pernil x kilo','KG',21000,0,0,now(),now()),
  ('1628','Rebanado x kilo','KG',23000,0,0,now(),now()),
  ('1735','Tocineta plancha','KG',24000,0,0,now(),now()),
  ('1615','Tocineta – Barriguero x kilo','KG',22000,0,0,now(),now()),
  ('1619','Tocino Corriente x kilo','KG',15000,0,0,now(),now()),
  ('17380','Trocitos de cerdo KILO','KG',16000,0,0,now(),now()),
  ('1618','Tocino Especial x kilo','KG',18000,0,0,now(),now()),
  ('1731','Recorte de garra','KG',7000,0,0,now(),now()),
  ('1719','Garra','KG',8000,0,0,now(),now()),
  ('1720','Trompa x kilo','KG',9000,0,0,now(),now()),
  ('1721','Lengua','KG',14000,0,0,now(),now()),
  ('1665','Carne molida corriente x kilo','KG',18000,0,0,now(),now()),
  ('1671','Carne molida especial x kilo','KG',22000,0,0,now(),now()),
  ('1649','Chorizo seleccionado x 1 kg x 10 unds','KG',20000,0,0,now(),now()),
  ('1678','Chorizo seleccionado x unidad','UND',2200,0,0,now(),now()),
  ('1649B','Recorte chorizo x kilo','KG',12000,0,0,now(),now()),
  ('1717','Chuleton de brazo x kilo','KG',21000,0,0,now(),now()),
  ('1207','Chuleton de ossobuco x kilo','KG',19000,0,0,now(),now()),
  ('1206','Chuleton de pierna x kilo','KG',20000,0,0,now(),now()),
  ('1043','Cojin para lechona x kilo','KG',15000,0,0,now(),now()),
  ('1662','Costilla especial x kilo','KG',23000,0,0,now(),now()),
  ('1042','Forro de tocino completo con cabeza para lechona','KG',17000,0,0,now(),now()),
  ('1676','Matambre de cerdo x kilo','KG',25000,0,0,now(),now()),
  ('1621','Orejas x kilo','KG',8000,0,0,now(),now()),
  ('1041','Punta de anca x kilo','KG',24000,0,0,now(),now()),
  ('1205','Solomo de cerdo x kilo','KG',28000,0,0,now(),now()),
  ('1211','Tabla de cerdo x kilo','KG',16000,0,0,now(),now()),
  ('1212','Muchacho de cerdo x kilo','KG',20000,0,0,now(),now()),
  ('1213','Posta de cerdo x kilo','KG',21000,0,0,now(),now()),
  ('1214','Bola-huevo aldana de cerdo x kilo','KG',22000,0,0,now(),now()),
  ('1215','Cadera-ampolleta de cerdo x kilo','KG',21000,0,0,now(),now()),
  ('8','Asadura','KG',6000,0,0,now(),now()),
  ('7','Menudo','KG',5500,0,0,now(),now())
on conflict (codigo_plu) do update set
  nombre = excluded.nombre,
  unidad = excluded.unidad,
  precio = excluded.precio,
  updated_at = now(),
  precio_updated_at = now();

-- ─── servicios ──────────────────────────────────────────────────────────────
create table if not exists public.catalogo_servicios (
  codigo text primary key,
  nombre text not null,
  precio_por_kg numeric(14,0) not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.catalogo_servicios (codigo, nombre, precio_por_kg) values
  ('911','PICADO',500),
  ('912','MOLIDO',600),
  ('913','REMOLIDO',700),
  ('914','ABIERTO',400),
  ('915','TIRAS',500),
  ('916','PORCIONADO',800),
  ('918','SEPARACION GRASA TOCINO',900)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  precio_por_kg = excluded.precio_por_kg,
  updated_at = now();

alter table public.catalogo_servicios enable row level security;
drop policy if exists "Servicios visibles autenticados" on public.catalogo_servicios;
create policy "Servicios visibles autenticados" on public.catalogo_servicios
  for select to authenticated using (public.current_app_role() is not null);
grant select on public.catalogo_servicios to authenticated;
grant all on public.catalogo_servicios to service_role;

-- ─── proyección del día ─────────────────────────────────────────────────────
create table if not exists public.proyeccion_dia (
  fecha date primary key,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.proyeccion_dia_lineas (
  fecha date not null references public.proyeccion_dia(fecha) on delete cascade,
  codigo_plu text not null references public.catalogo_cortes(codigo_plu),
  nombre text not null,
  unidad public.unidad_medida not null default 'KG',
  existen numeric(14,4) not null default 0,
  desposte numeric(14,4) not null default 0,
  proyectado numeric(14,4) not null default 0,
  primary key (fecha, codigo_plu)
);

create index if not exists proyeccion_dia_lineas_fecha_idx on public.proyeccion_dia_lineas(fecha);

alter table public.proyeccion_dia enable row level security;
alter table public.proyeccion_dia_lineas enable row level security;
drop policy if exists "Proyeccion visible autenticados" on public.proyeccion_dia;
create policy "Proyeccion visible autenticados" on public.proyeccion_dia
  for select to authenticated using (public.current_app_role() is not null);
drop policy if exists "Proyeccion lineas visible autenticados" on public.proyeccion_dia_lineas;
create policy "Proyeccion lineas visible autenticados" on public.proyeccion_dia_lineas
  for select to authenticated using (public.current_app_role() is not null);
grant select on public.proyeccion_dia, public.proyeccion_dia_lineas to authenticated;
grant all on public.proyeccion_dia, public.proyeccion_dia_lineas to service_role;

-- ─── inventario real (registros de pesaje) ──────────────────────────────────
create table if not exists public.inventario_real_registros (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  codigo_plu text not null references public.catalogo_cortes(codigo_plu),
  kilos numeric(14,4) not null check (kilos > 0),
  nota text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists inventario_real_fecha_plu_idx
  on public.inventario_real_registros(fecha, codigo_plu);

alter table public.inventario_real_registros enable row level security;
drop policy if exists "Inventario real visible autenticados" on public.inventario_real_registros;
create policy "Inventario real visible autenticados" on public.inventario_real_registros
  for select to authenticated using (public.current_app_role() is not null);
grant select on public.inventario_real_registros to authenticated;
grant all on public.inventario_real_registros to service_role;

-- ─── helpers fecha Bogotá ───────────────────────────────────────────────────
create or replace function public.fecha_ops(p_ts timestamptz default now())
returns date language sql stable set search_path = public as $$
  select (p_ts at time zone 'America/Bogota')::date;
$$;

create or replace function public.proyeccion_fecha_activa(p_fecha date default public.fecha_ops())
returns date language sql stable set search_path = public as $$
  select coalesce(
    (select fecha from public.proyeccion_dia where fecha = p_fecha),
    (select max(fecha) from public.proyeccion_dia where fecha <= p_fecha)
  );
$$;

-- Vendido = kilos de pedidos verificados (y posteriores) del día ops, no cancelados/rechazados.
create or replace function public.kilos_vendidos_dia(p_fecha date, p_plu text)
returns numeric language sql stable set search_path = public as $$
  select coalesce(sum(l.cantidad), 0)
  from public.pedido_lineas l
  join public.pedidos p on p.id = l.pedido_id
  where l.codigo_plu = p_plu
    and p.status not in ('capturado','en_correccion','rechazado','cancelado')
    and p.verified_at is not null
    and public.fecha_ops(p.verified_at) = p_fecha;
$$;

create or replace function public.kilos_reales_dia(p_fecha date, p_plu text)
returns numeric language sql stable set search_path = public as $$
  select coalesce(
    (select pl.existen from public.proyeccion_dia_lineas pl
      where pl.fecha = public.proyeccion_fecha_activa(p_fecha) and pl.codigo_plu = p_plu),
    0
  ) + coalesce(
    (select sum(r.kilos) from public.inventario_real_registros r
      where r.fecha = p_fecha and r.codigo_plu = p_plu),
    0
  );
$$;

-- Vista operativa del día (proyección activa + métricas del día solicitado)
create or replace function public.dia_disponibilidad(p_fecha date default public.fecha_ops())
returns table (
  fecha_ops date,
  fecha_proyeccion date,
  codigo_plu text,
  nombre text,
  unidad public.unidad_medida,
  existen numeric,
  desposte numeric,
  proyectado numeric,
  vendido numeric,
  disponible numeric,
  real_kg numeric,
  desfase numeric,
  avance_pct numeric,
  proyeccion_updated_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
declare
  v_proy date := public.proyeccion_fecha_activa(p_fecha);
begin
  if v_proy is null then
    return;
  end if;
  return query
  select
    p_fecha as fecha_ops,
    v_proy as fecha_proyeccion,
    pl.codigo_plu,
    pl.nombre,
    pl.unidad,
    pl.existen,
    pl.desposte,
    pl.proyectado,
    public.kilos_vendidos_dia(p_fecha, pl.codigo_plu) as vendido,
    greatest(pl.proyectado - public.kilos_vendidos_dia(p_fecha, pl.codigo_plu), 0) as disponible,
    public.kilos_reales_dia(p_fecha, pl.codigo_plu) as real_kg,
    pl.proyectado - public.kilos_reales_dia(p_fecha, pl.codigo_plu) as desfase,
    case when pl.proyectado > 0
      then least(round((public.kilos_reales_dia(p_fecha, pl.codigo_plu) / pl.proyectado) * 100, 1), 999)
      else 0 end as avance_pct,
    pd.updated_at as proyeccion_updated_at
  from public.proyeccion_dia_lineas pl
  join public.proyeccion_dia pd on pd.fecha = pl.fecha
  where pl.fecha = v_proy
  order by pl.nombre;
end $$;

grant execute on function public.dia_disponibilidad(date) to authenticated;

-- ─── precios: solo admin (general) ──────────────────────────────────────────
create or replace function public.admin_set_precio(p_plu text, p_precio numeric)
returns public.catalogo_cortes language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_c public.catalogo_cortes;
begin
  if v_role is distinct from 'general' then
    raise exception 'Solo el admin puede actualizar precios' using errcode = '42501';
  end if;
  if p_precio < 0 then raise exception 'El precio no puede ser negativo'; end if;
  update public.catalogo_cortes
    set precio = p_precio, updated_at = now(), precio_updated_at = now()
    where codigo_plu = p_plu
  returning * into v_c;
  if not found then raise exception 'Corte no encontrado'; end if;
  return v_c;
end $$;

create or replace function public.contable_set_precio(p_plu text, p_precio numeric)
returns public.catalogo_cortes language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Los precios los actualiza el admin, no Contable' using errcode = '42501';
end $$;

create or replace function public.admin_set_servicio_precio(p_codigo text, p_precio numeric)
returns public.catalogo_servicios language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_s public.catalogo_servicios;
begin
  if v_role is distinct from 'general' then
    raise exception 'Solo el admin puede actualizar precios de servicios' using errcode = '42501';
  end if;
  if p_precio < 0 then raise exception 'El precio no puede ser negativo'; end if;
  update public.catalogo_servicios
    set precio_por_kg = p_precio, updated_at = now()
    where codigo = p_codigo
  returning * into v_s;
  if not found then raise exception 'Servicio no encontrado'; end if;
  return v_s;
end $$;

grant execute on function public.admin_set_precio(text, numeric) to authenticated;
grant execute on function public.admin_set_servicio_precio(text, numeric) to authenticated;

-- ─── proyección upsert (admin) ───────────────────────────────────────────────
create or replace function public.admin_upsert_proyeccion(p_fecha date, p_lineas jsonb)
returns public.proyeccion_dia language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_p public.proyeccion_dia;
  v_item jsonb;
  v_plu text;
  v_nombre text;
  v_unidad public.unidad_medida;
  v_existen numeric;
  v_desposte numeric;
  v_proy numeric;
begin
  if v_role is distinct from 'general' then
    raise exception 'Solo el admin puede editar la proyección' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(p_lineas, '[]'::jsonb)) = 0 then
    raise exception 'La proyección debe tener al menos una línea';
  end if;

  insert into public.proyeccion_dia (fecha, updated_at, updated_by)
  values (p_fecha, now(), auth.uid())
  on conflict (fecha) do update set updated_at = now(), updated_by = auth.uid()
  returning * into v_p;

  delete from public.proyeccion_dia_lineas where fecha = p_fecha;

  for v_item in select * from jsonb_array_elements(p_lineas)
  loop
    v_plu := trim(coalesce(v_item->>'codigo_plu', ''));
    if v_plu = '' then continue; end if;
    select c.nombre, c.unidad into v_nombre, v_unidad
      from public.catalogo_cortes c where c.codigo_plu = v_plu;
    if v_nombre is null then
      raise exception 'Producto % no está en el catálogo', v_plu;
    end if;
    v_existen := coalesce((v_item->>'existen')::numeric, 0);
    v_desposte := coalesce((v_item->>'desposte')::numeric, 0);
    v_proy := coalesce(
      nullif((v_item->>'proyectado')::numeric, null),
      v_existen + v_desposte
    );
    if v_existen < 0 or v_desposte < 0 or v_proy < 0 then
      raise exception 'Cantidades negativas no permitidas en %', v_plu;
    end if;
    insert into public.proyeccion_dia_lineas (fecha, codigo_plu, nombre, unidad, existen, desposte, proyectado)
    values (p_fecha, v_plu, coalesce(nullif(trim(v_item->>'nombre'),''), v_nombre), v_unidad, v_existen, v_desposte, v_proy);
  end loop;

  select * into v_p from public.proyeccion_dia where fecha = p_fecha;
  return v_p;
end $$;

grant execute on function public.admin_upsert_proyeccion(date, jsonb) to authenticated;

-- ─── registro inventario real ───────────────────────────────────────────────
create or replace function public.inventario_registrar_real(
  p_codigo_plu text,
  p_kilos numeric,
  p_fecha date default public.fecha_ops(),
  p_nota text default null
)
returns public.inventario_real_registros language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_r public.inventario_real_registros;
begin
  if v_role is null or v_role not in ('inventario','general') then
    raise exception 'Solo inventario puede registrar peso real' using errcode = '42501';
  end if;
  -- Admin (general) solo lectura en UI; bloquear escritura si es general
  if v_role = 'general' then
    raise exception 'El admin puede ver el inventario real pero no editarlo' using errcode = '42501';
  end if;
  if p_kilos is null or p_kilos <= 0 then
    raise exception 'Los kilos deben ser mayores a 0';
  end if;
  if not exists (select 1 from public.catalogo_cortes where codigo_plu = p_codigo_plu) then
    raise exception 'Producto no encontrado';
  end if;
  insert into public.inventario_real_registros (fecha, codigo_plu, kilos, nota, created_by)
  values (p_fecha, p_codigo_plu, p_kilos, nullif(trim(coalesce(p_nota,'')), ''), auth.uid())
  returning * into v_r;
  return v_r;
end $$;

grant execute on function public.inventario_registrar_real(text, numeric, date, text) to authenticated;

-- ─── insertar líneas con servicio ───────────────────────────────────────────
create or replace function public._insertar_lineas(p_pedido uuid, p_lineas jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.pedido_lineas (
    pedido_id, orden, codigo_plu, nombre, cantidad, unidad,
    preparacion, empaque, precio_unitario,
    servicio_codigo, servicio_nombre, servicio_precio_kg, precio_carne_kg
  )
  select p_pedido, (x.ord - 1)::int,
    coalesce(x.v->>'codigo_plu', ''), coalesce(x.v->>'nombre', ''),
    coalesce((x.v->>'cantidad')::numeric, 1),
    coalesce(x.v->>'unidad', 'KG')::public.unidad_medida,
    nullif(x.v->>'preparacion', ''), nullif(x.v->>'empaque', ''),
    coalesce((x.v->>'precio_unitario')::numeric, 0),
    nullif(trim(coalesce(x.v->>'servicio_codigo','')), ''),
    nullif(trim(coalesce(x.v->>'servicio_nombre','')), ''),
    coalesce((x.v->>'servicio_precio_kg')::numeric, 0),
    coalesce((x.v->>'precio_carne_kg')::numeric, (x.v->>'precio_unitario')::numeric, 0)
  from jsonb_array_elements(coalesce(p_lineas, '[]'::jsonb)) with ordinality as x(v, ord);
end $$;

-- Precio línea = carne + servicio (snapshot al crear)
create or replace function public.crear_pedido(
  p_origen public.pedido_origen,
  p_cliente jsonb,
  p_lineas jsonb,
  p_notas text default null,
  p_preferencia_peso public.preferencia_peso default null
)
returns public.pedidos language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_p public.pedidos;
  v_nombre text;
  v_codigo text;
begin
  if v_role is null or v_role not in ('general','comercial') then
    raise exception 'Tu rol no puede crear pedidos' using errcode = '42501';
  end if;
  if coalesce(trim(p_cliente->>'cliente_nombre'), '') = '' then
    raise exception 'El nombre del cliente es obligatorio';
  end if;
  if jsonb_array_length(coalesce(p_lineas, '[]'::jsonb)) = 0 then
    raise exception 'El pedido debe tener al menos una línea';
  end if;
  select full_name, codigo_operario into v_nombre, v_codigo from public.profiles where id = auth.uid();
  insert into public.pedidos (
    origen, cliente_nombre, cliente_telefono, cliente_chat_id, cliente_direccion,
    cliente_barrio, cliente_ciudad, cliente_cedula, notas_comercial, preferencia_peso,
    comercial_id, comercial_nombre, comercial_codigo
  )
  values (
    p_origen, trim(p_cliente->>'cliente_nombre'), p_cliente->>'cliente_telefono', p_cliente->>'cliente_chat_id',
    p_cliente->>'cliente_direccion', p_cliente->>'cliente_barrio', p_cliente->>'cliente_ciudad', p_cliente->>'cliente_cedula',
    nullif(trim(coalesce(p_notas,'')), ''), p_preferencia_peso,
    auth.uid(), v_nombre, v_codigo
  )
  returning * into v_p;
  perform public._insertar_lineas(v_p.id, p_lineas);

  -- Snapshot precios: carne del catálogo + servicio del catálogo
  update public.pedido_lineas l set
    precio_carne_kg = c.precio,
    servicio_precio_kg = case
      when l.servicio_codigo is null then 0
      else coalesce(
        (select s.precio_por_kg from public.catalogo_servicios s where s.codigo = l.servicio_codigo),
        l.servicio_precio_kg,
        0
      )
    end,
    servicio_nombre = case
      when l.servicio_codigo is null then null
      else coalesce(
        (select s.nombre from public.catalogo_servicios s where s.codigo = l.servicio_codigo),
        l.servicio_nombre
      )
    end,
    precio_unitario = c.precio + case
      when l.servicio_codigo is null then 0
      else coalesce(
        (select s.precio_por_kg from public.catalogo_servicios s where s.codigo = l.servicio_codigo),
        l.servicio_precio_kg,
        0
      )
    end
  from public.catalogo_cortes c
  where l.pedido_id = v_p.id and l.codigo_plu = c.codigo_plu;

  perform public._recalcular_monto(v_p.id);
  insert into public.pedido_eventos (pedido_id, actor_id, actor_role, accion, to_status, detalle)
  values (v_p.id, auth.uid(), v_role, 'pedido_creado', 'capturado',
    coalesce(v_nombre,'') || ' (' || coalesce(v_codigo,'sin código') || ')');
  select * into v_p from public.pedidos where id = v_p.id;
  return v_p;
end $$;

-- Reserva sobre proyección (lock serializado)
create or replace function public.reservar_inventario_pedido(p_pedido uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_disp numeric;
  v_proy date;
  v_fecha date := public.fecha_ops();
  v_nombre text;
begin
  perform pg_advisory_xact_lock(hashtext('inventario-proyeccion'));
  v_proy := public.proyeccion_fecha_activa(v_fecha);
  if v_proy is null then
    raise exception 'No hay proyección creada. El admin debe cargar la proyección del día.';
  end if;

  for r in
    select l.codigo_plu, max(l.nombre) as nombre, sum(l.cantidad) as qty
    from public.pedido_lineas l
    where l.pedido_id = p_pedido
    group by l.codigo_plu
  loop
    select pl.proyectado, pl.nombre into v_disp, v_nombre
      from public.proyeccion_dia_lineas pl
      where pl.fecha = v_proy and pl.codigo_plu = r.codigo_plu
      for update;
    if v_disp is null then
      raise exception 'El producto % no está en la proyección activa', coalesce(r.nombre, r.codigo_plu);
    end if;
    v_disp := greatest(v_disp - public.kilos_vendidos_dia(v_fecha, r.codigo_plu), 0);
    if v_disp + 0.0001 < r.qty then
      raise exception 'No hay suficiente disponible de % (disponible %, pedido %)',
        coalesce(v_nombre, r.nombre, r.codigo_plu), v_disp, r.qty;
    end if;
  end loop;

  -- Mantiene flag + reserved catálogo para el flujo de desposte existente
  for r in
    select l.codigo_plu, sum(l.cantidad) as qty
    from public.pedido_lineas l
    where l.pedido_id = p_pedido
    group by l.codigo_plu
  loop
    update public.catalogo_cortes
      set reserved = reserved + r.qty, updated_at = now()
      where codigo_plu = r.codigo_plu;
  end loop;
  update public.pedidos set inventario_reservado = true where id = p_pedido;
end $$;

create or replace function public.actualizar_pedido(
  p_pedido uuid,
  p_cliente jsonb,
  p_lineas jsonb default null,
  p_notas_comercial text default null,
  p_preferencia_peso public.preferencia_peso default null
)
returns public.pedidos language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_p public.pedidos;
begin
  if v_role is null or v_role not in ('general','comercial') then
    raise exception 'Tu rol no puede editar pedidos' using errcode = '42501';
  end if;
  select * into v_p from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_p.status not in ('capturado','en_correccion') then
    raise exception 'Solo se puede editar un pedido capturado o en corrección';
  end if;
  if coalesce(trim(p_cliente->>'cliente_nombre'), '') = '' then
    raise exception 'El nombre del cliente es obligatorio';
  end if;
  update public.pedidos set
    cliente_nombre = trim(p_cliente->>'cliente_nombre'),
    cliente_telefono = p_cliente->>'cliente_telefono',
    cliente_direccion = p_cliente->>'cliente_direccion',
    cliente_barrio = p_cliente->>'cliente_barrio',
    cliente_ciudad = p_cliente->>'cliente_ciudad',
    cliente_cedula = p_cliente->>'cliente_cedula',
    notas_comercial = nullif(trim(coalesce(p_notas_comercial, '')), ''),
    preferencia_peso = p_preferencia_peso,
    updated_at = now()
  where id = p_pedido;
  if p_lineas is not null then
    if jsonb_array_length(p_lineas) = 0 then
      raise exception 'El pedido debe tener al menos una línea';
    end if;
    delete from public.pedido_lineas where pedido_id = p_pedido;
    perform public._insertar_lineas(p_pedido, p_lineas);
    update public.pedido_lineas l set
      precio_carne_kg = c.precio,
      servicio_precio_kg = case
        when l.servicio_codigo is null then 0
        else coalesce(
          (select s.precio_por_kg from public.catalogo_servicios s where s.codigo = l.servicio_codigo),
          l.servicio_precio_kg,
          0
        )
      end,
      servicio_nombre = case
        when l.servicio_codigo is null then null
        else coalesce(
          (select s.nombre from public.catalogo_servicios s where s.codigo = l.servicio_codigo),
          l.servicio_nombre
        )
      end,
      precio_unitario = c.precio + case
        when l.servicio_codigo is null then 0
        else coalesce(
          (select s.precio_por_kg from public.catalogo_servicios s where s.codigo = l.servicio_codigo),
          l.servicio_precio_kg,
          0
        )
      end
    from public.catalogo_cortes c
    where l.pedido_id = p_pedido and l.codigo_plu = c.codigo_plu;
    perform public._recalcular_monto(p_pedido);
  end if;
  insert into public.pedido_eventos (pedido_id, actor_id, actor_role, accion, detalle)
  values (p_pedido, auth.uid(), v_role, 'pedido_editado', 'Datos del cliente / líneas actualizados');
  select * into v_p from public.pedidos where id = p_pedido;
  return v_p;
end $$;
