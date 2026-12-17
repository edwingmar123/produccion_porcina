-- Existen y Real = inventario registrado − vendido (mismo valor neto).

create or replace function public.kilos_reales_dia(p_fecha date, p_plu text)
returns numeric language sql stable set search_path = public as $$
  select greatest(
    coalesce(
      (select sum(r.kilos) from public.inventario_real_registros r
        where r.fecha = p_fecha and r.codigo_plu = p_plu),
      0
    ) - public.kilos_vendidos_dia(p_fecha, p_plu),
    0
  );
$$;

-- Mapa neto por PLU (para columna Existen en proyección admin)
create or replace function public.inventario_stock_neto_dia(p_fecha date default public.fecha_ops())
returns table(codigo_plu text, kilos numeric)
language sql stable security definer set search_path = public as $$
  select c.codigo_plu, public.kilos_reales_dia(p_fecha, c.codigo_plu)
  from public.catalogo_cortes c
  order by c.nombre;
$$;

grant execute on function public.inventario_stock_neto_dia(date) to authenticated;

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
    -- Existen = Real = stock neto (inventario − vendido)
    public.kilos_reales_dia(p_fecha, pl.codigo_plu) as existen,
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
