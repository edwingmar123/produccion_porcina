-- Rutas comerciales: nombre + varias ciudades; se eligen al crear/editar pedido.

create table if not exists public.rutas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  ciudades text[] not null default '{}',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rutas_nombre_nonempty check (length(trim(nombre)) > 0)
);

create unique index if not exists rutas_nombre_unique_ci on public.rutas (lower(trim(nombre)));

alter table public.pedidos
  add column if not exists ruta_id uuid references public.rutas(id) on delete set null,
  add column if not exists ruta_nombre text;

alter table public.rutas enable row level security;
drop policy if exists "Rutas visibles autenticados" on public.rutas;
create policy "Rutas visibles autenticados" on public.rutas
  for select to authenticated using (public.current_app_role() is not null);

grant select on public.rutas to authenticated;
grant all on public.rutas to service_role;

-- Seed inicial (idempotente por nombre)
insert into public.rutas (nombre, ciudades)
select v.nombre, v.ciudades
from (values
  ('Valle 1', array['Cali','Yumbo','Jamundí','Palmira']),
  ('Valle 2', array['Buenaventura','Buga','Tuluá','Cartago']),
  ('Risaralda', array['Pereira','Dosquebradas','Santa Rosa de Cabal'])
) as v(nombre, ciudades)
where not exists (select 1 from public.rutas r where lower(r.nombre) = lower(v.nombre));

create or replace function public.comercial_upsert_ruta(
  p_nombre text,
  p_ciudades text[],
  p_id uuid default null
)
returns public.rutas language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_r public.rutas;
  v_nombre text := trim(coalesce(p_nombre, ''));
  v_ciudades text[];
begin
  if v_role is null or v_role not in ('comercial','general') then
    raise exception 'Solo comercial puede gestionar rutas' using errcode = '42501';
  end if;
  if v_nombre = '' then
    raise exception 'El nombre de la ruta es obligatorio';
  end if;
  select coalesce(array_agg(distinct trim(c)), '{}'::text[])
    into v_ciudades
  from unnest(coalesce(p_ciudades, '{}'::text[])) as c
  where length(trim(c)) > 0;
  if v_ciudades is null or cardinality(v_ciudades) = 0 then
    raise exception 'Agrega al menos una ciudad a la ruta';
  end if;

  if p_id is null then
    insert into public.rutas (nombre, ciudades, created_by, updated_at)
    values (v_nombre, v_ciudades, auth.uid(), now())
    returning * into v_r;
  else
    update public.rutas
      set nombre = v_nombre, ciudades = v_ciudades, updated_at = now()
      where id = p_id
    returning * into v_r;
    if not found then raise exception 'Ruta no encontrada'; end if;
  end if;
  return v_r;
end $$;

create or replace function public.comercial_delete_ruta(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
begin
  if v_role is null or v_role not in ('comercial','general') then
    raise exception 'Solo comercial puede eliminar rutas' using errcode = '42501';
  end if;
  delete from public.rutas where id = p_id;
end $$;

grant execute on function public.comercial_upsert_ruta(text, text[], uuid) to authenticated;
grant execute on function public.comercial_delete_ruta(uuid) to authenticated;

-- crear_pedido: guarda ruta_id / ruta_nombre desde p_cliente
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
  v_ruta_id uuid;
  v_ruta_nombre text;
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

  v_ruta_id := nullif(trim(coalesce(p_cliente->>'ruta_id','')), '')::uuid;
  if v_ruta_id is not null then
    select r.nombre into v_ruta_nombre from public.rutas r where r.id = v_ruta_id;
    if v_ruta_nombre is null then
      raise exception 'La ruta seleccionada no existe';
    end if;
  else
    v_ruta_nombre := nullif(trim(coalesce(p_cliente->>'ruta_nombre','')), '');
  end if;

  select full_name, codigo_operario into v_nombre, v_codigo from public.profiles where id = auth.uid();
  insert into public.pedidos (
    origen, cliente_nombre, cliente_telefono, cliente_chat_id, cliente_direccion,
    cliente_barrio, cliente_ciudad, cliente_cedula, notas_comercial, preferencia_peso,
    comercial_id, comercial_nombre, comercial_codigo, ruta_id, ruta_nombre
  )
  values (
    p_origen, trim(p_cliente->>'cliente_nombre'), p_cliente->>'cliente_telefono', p_cliente->>'cliente_chat_id',
    p_cliente->>'cliente_direccion', p_cliente->>'cliente_barrio', p_cliente->>'cliente_ciudad', p_cliente->>'cliente_cedula',
    nullif(trim(coalesce(p_notas,'')), ''), p_preferencia_peso,
    auth.uid(), v_nombre, v_codigo, v_ruta_id, v_ruta_nombre
  )
  returning * into v_p;
  perform public._insertar_lineas(v_p.id, p_lineas);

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
  v_ruta_id uuid;
  v_ruta_nombre text;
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

  v_ruta_id := nullif(trim(coalesce(p_cliente->>'ruta_id','')), '')::uuid;
  if v_ruta_id is not null then
    select r.nombre into v_ruta_nombre from public.rutas r where r.id = v_ruta_id;
    if v_ruta_nombre is null then
      raise exception 'La ruta seleccionada no existe';
    end if;
  else
    v_ruta_nombre := nullif(trim(coalesce(p_cliente->>'ruta_nombre','')), '');
  end if;

  update public.pedidos set
    cliente_nombre = trim(p_cliente->>'cliente_nombre'),
    cliente_telefono = p_cliente->>'cliente_telefono',
    cliente_direccion = p_cliente->>'cliente_direccion',
    cliente_barrio = p_cliente->>'cliente_barrio',
    cliente_ciudad = p_cliente->>'cliente_ciudad',
    cliente_cedula = p_cliente->>'cliente_cedula',
    ruta_id = v_ruta_id,
    ruta_nombre = v_ruta_nombre,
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

grant execute on function public.crear_pedido(
  public.pedido_origen, jsonb, jsonb, text, public.preferencia_peso
) to authenticated;

grant execute on function public.actualizar_pedido(
  uuid, jsonb, jsonb, text, public.preferencia_peso
) to authenticated;
