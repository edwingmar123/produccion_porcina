-- 2/2: inventario, códigos, trazabilidad. Correr DESPUÉS de 20261213135900.

alter table public.profiles add column if not exists codigo_operario text;

alter table public.pedidos
  add column if not exists comercial_id uuid,
  add column if not exists comercial_nombre text,
  add column if not exists comercial_codigo text,
  add column if not exists despostador_id uuid,
  add column if not exists despostador_nombre text,
  add column if not exists despostador_codigo text,
  add column if not exists inventario_reservado boolean not null default false;

create table if not exists public.catalogo_cortes (
  codigo_plu text primary key,
  nombre text not null,
  unidad public.unidad_medida not null default 'KG',
  precio numeric(14,0) not null default 0,
  stock numeric(12,3) not null default 0,
  reserved numeric(12,3) not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.catalogo_cortes (codigo_plu, nombre, unidad, precio, stock) values
  ('PLU-201','Lomo sin hueso','KG',26000,100),
  ('PLU-202','Chuleta ahumada','KG',24000,80),
  ('PLU-203','Chuleta fresca','KG',21000,80),
  ('PLU-204','Costilla','KG',19000,100),
  ('PLU-205','Bondiola','KG',23000,60),
  ('PLU-206','Tocino','KG',17000,50),
  ('PLU-207','Pernil','KG',20000,90),
  ('PLU-208','Solomito','KG',32000,40),
  ('PLU-209','Molida','KG',18000,70),
  ('PLU-210','Manitas','UND',4500,40),
  ('PLU-211','Espinazo','KG',12000,50),
  ('PLU-212','Chorizo','UND',3500,80)
on conflict (codigo_plu) do nothing;

alter table public.catalogo_cortes enable row level security;
drop policy if exists "Catalogo visible autenticados" on public.catalogo_cortes;
create policy "Catalogo visible autenticados" on public.catalogo_cortes
  for select to authenticated using (public.current_app_role() is not null);

grant select on public.catalogo_cortes to authenticated;
grant all on public.catalogo_cortes to service_role;

create or replace function public.stock_disponible(p_plu text)
returns numeric language sql stable set search_path = public as $$
  select greatest(coalesce(c.stock,0) - coalesce(c.reserved,0), 0)
  from public.catalogo_cortes c where c.codigo_plu = p_plu;
$$;

create or replace function public.reservar_inventario_pedido(p_pedido uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_disp numeric;
begin
  perform pg_advisory_xact_lock(hashtext('inventario-cortes'));
  for r in
    select l.codigo_plu, sum(l.cantidad) as qty
    from public.pedido_lineas l
    where l.pedido_id = p_pedido
    group by l.codigo_plu
  loop
    select greatest(coalesce(stock,0) - coalesce(reserved,0), 0) into v_disp
      from public.catalogo_cortes where codigo_plu = r.codigo_plu for update;
    if v_disp is null then
      raise exception 'El corte % no está en el catálogo', r.codigo_plu;
    end if;
    if v_disp + 0.0001 < r.qty then
      raise exception 'No hay suficiente inventario de % (disponible %, pedido %)', r.codigo_plu, v_disp, r.qty;
    end if;
    update public.catalogo_cortes
      set reserved = reserved + r.qty, updated_at = now()
      where codigo_plu = r.codigo_plu;
  end loop;
  update public.pedidos set inventario_reservado = true where id = p_pedido;
end $$;

create or replace function public.liberar_inventario_pedido(p_pedido uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if not exists (select 1 from public.pedidos where id = p_pedido and inventario_reservado) then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtext('inventario-cortes'));
  for r in
    select l.codigo_plu, sum(l.cantidad) as qty
    from public.pedido_lineas l
    where l.pedido_id = p_pedido
    group by l.codigo_plu
  loop
    update public.catalogo_cortes
      set reserved = greatest(reserved - r.qty, 0), updated_at = now()
      where codigo_plu = r.codigo_plu;
  end loop;
  update public.pedidos set inventario_reservado = false where id = p_pedido;
end $$;

create or replace function public.consumir_inventario_real(p_pedido uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  perform pg_advisory_xact_lock(hashtext('inventario-cortes'));
  for r in
    select l.codigo_plu, sum(l.cantidad) as pedida, sum(coalesce(l.cantidad_real, l.cantidad)) as real
    from public.pedido_lineas l
    where l.pedido_id = p_pedido
    group by l.codigo_plu
  loop
    update public.catalogo_cortes
      set
        reserved = case
          when exists (select 1 from public.pedidos p where p.id = p_pedido and p.inventario_reservado)
            then greatest(reserved - r.pedida, 0)
          else reserved
        end,
        stock = stock - r.real,
        updated_at = now()
      where codigo_plu = r.codigo_plu;
  end loop;
  update public.pedidos set inventario_reservado = false where id = p_pedido;
end $$;

create or replace function public.actualizar_perfil_operario(p_full_name text, p_codigo text)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare
  v_p public.profiles;
  v_nombre text := nullif(trim(coalesce(p_full_name, '')), '');
  v_codigo text := nullif(trim(coalesce(p_codigo, '')), '');
begin
  if auth.uid() is null then raise exception 'No autorizado' using errcode = '42501'; end if;
  if v_nombre is null then raise exception 'Escribe tu nombre'; end if;
  if v_codigo is null then raise exception 'Escribe tu código'; end if;
  update public.profiles
    set full_name = v_nombre, codigo_operario = v_codigo
    where id = auth.uid()
  returning * into v_p;
  if not found then raise exception 'Perfil no encontrado'; end if;
  return v_p;
end $$;

create or replace function public.inventario_set_stock(p_plu text, p_stock numeric)
returns public.catalogo_cortes language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_c public.catalogo_cortes;
begin
  if v_role is null or v_role not in ('inventario','general') then
    raise exception 'Solo inventario puede actualizar cantidades' using errcode = '42501';
  end if;
  if p_stock < 0 then raise exception 'El stock no puede ser negativo'; end if;
  update public.catalogo_cortes
    set stock = p_stock, updated_at = now()
    where codigo_plu = p_plu
  returning * into v_c;
  if not found then raise exception 'Corte no encontrado'; end if;
  return v_c;
end $$;

create or replace function public.contable_set_precio(p_plu text, p_precio numeric)
returns public.catalogo_cortes language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_c public.catalogo_cortes;
begin
  if v_role is null or v_role not in ('contable','general') then
    raise exception 'Solo contable puede actualizar precios' using errcode = '42501';
  end if;
  if p_precio < 0 then raise exception 'El precio no puede ser negativo'; end if;
  update public.catalogo_cortes
    set precio = p_precio, updated_at = now()
    where codigo_plu = p_plu
  returning * into v_c;
  if not found then raise exception 'Corte no encontrado'; end if;
  return v_c;
end $$;

create or replace function public.asignar_despostador(p_pedido uuid, p_user uuid)
returns public.pedidos language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_p public.pedidos;
  v_nombre text;
  v_codigo text;
  v_target_role public.app_role;
begin
  if v_role is null or v_role not in ('carnicero','general') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_p from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_p.status <> 'verificado_comercial' then
    raise exception 'Solo se asigna un pedido pendiente de desposte';
  end if;
  select ur.role into v_target_role from public.user_roles ur where ur.user_id = p_user;
  if v_target_role is distinct from 'carnicero' then
    raise exception 'El usuario no es despostador';
  end if;
  select full_name, codigo_operario into v_nombre, v_codigo from public.profiles where id = p_user;
  update public.pedidos set
    despostador_id = p_user,
    despostador_nombre = v_nombre,
    despostador_codigo = v_codigo,
    updated_at = now()
  where id = p_pedido
  returning * into v_p;
  insert into public.pedido_eventos (pedido_id, actor_id, actor_role, accion, detalle)
  values (p_pedido, auth.uid(), v_role, 'asignar_despostador',
    coalesce(v_nombre,'') || ' (' || coalesce(v_codigo,'sin código') || ')');
  return v_p;
end $$;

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
  -- Precio del catálogo (comercial no lo define)
  update public.pedido_lineas l
    set precio_unitario = c.precio
    from public.catalogo_cortes c
    where l.pedido_id = v_p.id and l.codigo_plu = c.codigo_plu;
  perform public._recalcular_monto(v_p.id);
  insert into public.pedido_eventos (pedido_id, actor_id, actor_role, accion, to_status, detalle)
  values (v_p.id, auth.uid(), v_role, 'pedido_creado', 'capturado',
    coalesce(v_nombre,'') || ' (' || coalesce(v_codigo,'sin código') || ')');
  select * into v_p from public.pedidos where id = v_p.id;
  return v_p;
end $$;

create or replace function public.verificar_stock(
  p_pedido uuid,
  p_ajustes jsonb,
  p_novedades text default null
)
returns public.pedidos language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_p public.pedidos;
  v_from public.pedido_status;
  v_item jsonb;
  v_linea_id uuid;
  v_qty numeric;
begin
  if v_role is null or (v_role <> 'general' and v_role <> 'carnicero') then
    raise exception 'Solo el despostador puede confirmar el corte' using errcode = '42501';
  end if;
  select * into v_p from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_p.status <> 'verificado_comercial' then
    raise exception 'El pedido no está pendiente de desposte';
  end if;
  v_from := v_p.status;

  for v_item in select * from jsonb_array_elements(coalesce(p_ajustes, '[]'::jsonb))
  loop
    v_linea_id := (v_item->>'linea_id')::uuid;
    v_qty := coalesce((v_item->>'cantidad_disponible')::numeric, 0);
    if v_qty <= 0 then
      raise exception 'Indica la cantidad real pesada (debe ser mayor que 0)';
    end if;
    update public.pedido_lineas set cantidad_real = v_qty
    where id = v_linea_id and pedido_id = p_pedido;
  end loop;

  perform public.consumir_inventario_real(p_pedido);

  update public.pedidos set
    monto_estimado = coalesce((
      select sum(round(coalesce(l.cantidad_real, l.cantidad) * l.precio_unitario))
      from public.pedido_lineas l where l.pedido_id = p_pedido
    ), 0),
    novedades_carnicero = nullif(trim(coalesce(p_novedades, '')), ''),
    status = 'stock_verificado',
    status_changed_at = now(),
    updated_at = now()
  where id = p_pedido
  returning * into v_p;

  insert into public.pedido_eventos (pedido_id, actor_id, actor_role, accion, from_status, to_status, detalle)
  values (p_pedido, auth.uid(), v_role, 'verificar_stock', v_from, 'stock_verificado', 'Corte y empacado');

  return v_p;
end $$;

create or replace function public.transicionar_pedido(
  p_pedido uuid,
  p_to public.pedido_status,
  p_nota text default null,
  p_monto_pagado numeric default null
)
returns public.pedidos language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_p public.pedidos;
  v_from public.pedido_status;
  v_allowed public.app_role;
  v_accion text;
  v_nota_req boolean;
  v_nota text := nullif(trim(coalesce(p_nota, '')), '');
begin
  if v_role is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_p from public.pedidos where id = p_pedido for update;
  if not found then
    raise exception 'Pedido no encontrado';
  end if;
  v_from := v_p.status;

  select r.rol::public.app_role, r.accion, r.nota into v_allowed, v_accion, v_nota_req
    from (values
    ('capturado','verificado_comercial','comercial','verificar_pedido',false),
    ('capturado','rechazado','comercial','rechazar_pedido',true),
    ('capturado','en_correccion','comercial','enviar_a_correccion',true),
    ('verificado_comercial','stock_verificado','carnicero','verificar_stock',false),
    ('stock_verificado','pago_marcado','comercial','marcar_pago_listo',false),
    ('stock_verificado','en_correccion','comercial','devolver_a_comercial',true),
    ('pago_marcado','liberado_produccion','contable','verificar_pago',false),
    ('en_correccion','capturado','comercial','regresar_a_captura',false),
    ('en_correccion','verificado_comercial','comercial','verificar_pedido',false),
    ('stock_verificado','pago_solicitado','contable','solicitar_pago',false),
    ('pago_solicitado','comprobante_recibido','contable','marcar_comprobante_recibido',false),
    ('pago_solicitado','liberado_produccion','contable','validar_pago_y_liberar',false),
    ('pago_solicitado','cancelado','contable','cancelar_pedido',true),
    ('comprobante_recibido','liberado_produccion','contable','validar_pago_y_liberar',false),
    ('comprobante_recibido','pago_solicitado','contable','rechazar_comprobante',true),
    ('liberado_produccion','listo_despacho','comercial','marcar_listo_despacho',false)
  ) as r(desde, hacia, rol, accion, nota)
  where r.desde = v_from::text and r.hacia = p_to::text
    and (v_role = 'general' or r.rol = v_role::text);

  if v_accion is null then
    raise exception 'Transición no permitida: % → %', v_from, p_to;
  end if;
  if v_nota_req and v_nota is null then
    raise exception 'Debes escribir una nota para esta acción';
  end if;
  if p_to = 'pago_marcado' and (p_monto_pagado is null or p_monto_pagado <= 0) then
    raise exception 'Indica el monto pagado';
  end if;
  if p_to = 'liberado_produccion' and v_from in ('pago_solicitado','comprobante_recibido')
     and (p_monto_pagado is null or p_monto_pagado <= 0) and (v_p.monto_pagado is null or v_p.monto_pagado <= 0) then
    raise exception 'Indica el monto pagado';
  end if;

  if p_to = 'verificado_comercial' and not v_p.inventario_reservado then
    perform public.reservar_inventario_pedido(p_pedido);
  end if;
  if p_to in ('rechazado','cancelado') or (p_to = 'en_correccion' and v_from = 'verificado_comercial') then
    perform public.liberar_inventario_pedido(p_pedido);
  end if;
  if p_to = 'capturado' and v_from = 'en_correccion' then
    perform public.liberar_inventario_pedido(p_pedido);
  end if;

  update public.pedidos set
    status = p_to,
    status_changed_at = now(),
    updated_at = now(),
    verified_at = case
      when p_to = 'verificado_comercial' and verified_at is null then now()
      else verified_at
    end,
    payment_requested_at = case
      when p_to = 'pago_solicitado' then now()
      when p_to = 'pago_marcado' and payment_requested_at is null then now()
      when p_to = 'liberado_produccion' and payment_requested_at is null then now()
      else payment_requested_at
    end,
    proof_received_at = case when p_to = 'comprobante_recibido' then now() else proof_received_at end,
    released_at = case when p_to = 'liberado_produccion' then now() else released_at end,
    monto_pagado = case
      when p_to = 'pago_marcado' then p_monto_pagado
      when p_to = 'liberado_produccion' and p_monto_pagado is not null and p_monto_pagado > 0 then p_monto_pagado
      else monto_pagado
    end,
    prep_done_at = case when p_to = 'listo_despacho' then now() else prep_done_at end,
    client_notified_at = case when p_to = 'notificado_cliente' or (p_to = 'archivado' and client_notified_at is null) then now() else client_notified_at end,
    archived_at = case when p_to = 'archivado' then now() else archived_at end
  where id = p_pedido
  returning * into v_p;

  if v_from = 'en_correccion' and p_to = 'verificado_comercial' then
    update public.pedido_lineas set cantidad_real = null where pedido_id = p_pedido;
  end if;

  if p_to = 'liberado_produccion' then
    update public.pedido_comprobantes set resultado = 'aceptado', validado_por = auth.uid()
    where pedido_id = p_pedido and resultado = 'pendiente';
  end if;
  if v_from = 'comprobante_recibido' and p_to = 'pago_solicitado' then
    update public.pedido_comprobantes set resultado = 'rechazado', validado_por = auth.uid(), nota = coalesce(v_nota, nota)
    where pedido_id = p_pedido and resultado = 'pendiente';
  end if;

  insert into public.pedido_eventos (pedido_id, actor_id, actor_role, accion, from_status, to_status, detalle)
  values (p_pedido, auth.uid(), v_role, v_accion, v_from, p_to, v_nota);

  if p_to = 'pago_solicitado' then
    insert into public.pedido_eventos (pedido_id, actor_id, actor_role, accion, detalle)
    values (p_pedido, auth.uid(), v_role, 'mensaje_simulado', 'Mensaje simulado enviado al cliente: instrucciones de pago (cuenta / QR)');
  end if;

  return v_p;
end $$;

grant execute on function public.actualizar_perfil_operario(text, text) to authenticated;
grant execute on function public.inventario_set_stock(text, numeric) to authenticated;
grant execute on function public.contable_set_precio(text, numeric) to authenticated;
grant execute on function public.asignar_despostador(uuid, uuid) to authenticated;
