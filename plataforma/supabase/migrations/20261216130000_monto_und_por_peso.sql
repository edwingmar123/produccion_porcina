-- Por unidad (UND) el precio es siempre $/kg; el monto usa el peso real (cantidad_real).
-- Antes de pesar, las líneas UND no aportan al estimado.

create or replace function public._recalcular_monto(p_pedido uuid)
returns void language sql security definer set search_path = public as $$
  update public.pedidos set monto_estimado = coalesce((
    select sum(round(
      case
        when l.unidad = 'UND' then coalesce(l.cantidad_real, 0) * l.precio_unitario
        else coalesce(l.cantidad_real, l.cantidad) * l.precio_unitario
      end
    ))
    from public.pedido_lineas l
    where l.pedido_id = p_pedido
  ), 0)
  where id = p_pedido;
$$;

-- Al confirmar desposte, misma regla (peso real × $/kg; und sin peso = 0)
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
  perform public._recalcular_monto(p_pedido);

  update public.pedidos set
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
