-- Rol despachador: revisa empaque → por_despachar → datos de salida → listo_despacho.
-- Quita «pago listo» y «listo despacho» de comercial.

alter type public.app_role add value if not exists 'despachador';
alter type public.pedido_status add value if not exists 'por_despachar';

-- Datos de salida / guía (CP-FR-009, 010, 012)
alter table public.pedidos
  add column if not exists despacho jsonb,
  add column if not exists despacho_formato text,
  add column if not exists despachado_at timestamptz,
  add column if not exists despachado_por uuid;

comment on column public.pedidos.despacho_formato is 'valle_risaralda | cartago | recogida';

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
    ('stock_verificado','en_correccion','comercial','devolver_a_comercial',true),
    ('stock_verificado','liberado_produccion','contable','verificar_pago',false),
    ('stock_verificado','pago_solicitado','contable','solicitar_pago',false),
    ('pago_marcado','liberado_produccion','contable','verificar_pago',false),
    ('en_correccion','capturado','comercial','regresar_a_captura',false),
    ('en_correccion','verificado_comercial','comercial','verificar_pedido',false),
    ('pago_solicitado','comprobante_recibido','contable','marcar_comprobante_recibido',false),
    ('pago_solicitado','liberado_produccion','contable','validar_pago_y_liberar',false),
    ('pago_solicitado','cancelado','contable','cancelar_pedido',true),
    ('comprobante_recibido','liberado_produccion','contable','validar_pago_y_liberar',false),
    ('comprobante_recibido','pago_solicitado','contable','rechazar_comprobante',true),
    -- Despachador: 1) verifica empaque/corte  2) entrega a transportadores
    ('stock_verificado','por_despachar','despachador','verificar_empaque',false),
    ('liberado_produccion','por_despachar','despachador','verificar_empaque',false),
    ('por_despachar','listo_despacho','despachador','marcar_listo_despacho',false)
  ) as r(desde, hacia, rol, accion, nota)
  where r.desde = v_from::text and r.hacia = p_to::text
    and (v_role = 'general' or r.rol = v_role::text);

  if v_accion is null then
    raise exception 'Transición no permitida: % → %', v_from, p_to;
  end if;
  if v_nota_req and v_nota is null then
    raise exception 'Debes escribir una nota para esta acción';
  end if;
  if p_to = 'listo_despacho' and (v_p.despacho is null or coalesce(v_p.despacho_formato, '') = '') then
    raise exception 'Completa los datos de despacho antes de marcar listo';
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
      when p_to = 'liberado_produccion' and payment_requested_at is null then now()
      else payment_requested_at
    end,
    proof_received_at = case when p_to = 'comprobante_recibido' then now() else proof_received_at end,
    released_at = case when p_to = 'liberado_produccion' then now() else released_at end,
    monto_pagado = case
      when p_to = 'liberado_produccion' and p_monto_pagado is not null and p_monto_pagado > 0 then p_monto_pagado
      else monto_pagado
    end,
    prep_done_at = case when p_to = 'listo_despacho' then now() else prep_done_at end,
    despachado_at = case when p_to = 'listo_despacho' then now() else despachado_at end,
    despachado_por = case when p_to = 'listo_despacho' then auth.uid() else despachado_por end,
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

-- Paso 1: empaque/corte OK → por_despachar
create or replace function public.despachador_verificar_empaque(p_pedido uuid)
returns public.pedidos language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_p public.pedidos;
begin
  if v_role is distinct from 'despachador' and v_role is distinct from 'general' then
    raise exception 'Solo el despachador puede verificar el empaque' using errcode = '42501';
  end if;
  select * into v_p from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_p.status not in ('stock_verificado', 'liberado_produccion') then
    raise exception 'El pedido no está pendiente de verificación de empaque';
  end if;
  return public.transicionar_pedido(p_pedido, 'por_despachar', null, null);
end $$;

grant execute on function public.despachador_verificar_empaque(uuid) to authenticated;

-- Paso 2: datos de salida + entrega a transportadores → listo_despacho
create or replace function public.despachador_marcar_listo(
  p_pedido uuid,
  p_formato text,
  p_despacho jsonb
)
returns public.pedidos language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.current_app_role();
  v_p public.pedidos;
begin
  if v_role is distinct from 'despachador' and v_role is distinct from 'general' then
    raise exception 'Solo el despachador puede marcar listo para despacho' using errcode = '42501';
  end if;
  if coalesce(trim(p_formato), '') not in ('valle_risaralda', 'cartago', 'recogida') then
    raise exception 'Formato de despacho no válido';
  end if;
  if p_despacho is null or p_despacho = '{}'::jsonb then
    raise exception 'Completa los datos de despacho';
  end if;

  select * into v_p from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_p.status is distinct from 'por_despachar' then
    raise exception 'Primero verifica el empaque; el pedido debe estar «por despachar»';
  end if;

  update public.pedidos set
    despacho = p_despacho,
    despacho_formato = p_formato,
    updated_at = now()
  where id = p_pedido;

  return public.transicionar_pedido(p_pedido, 'listo_despacho', null, null);
end $$;

grant execute on function public.despachador_marcar_listo(uuid, text, jsonb) to authenticated;
