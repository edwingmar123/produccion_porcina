-- Columna Real = kilos registrados por inventario − vendido del día (no negativo).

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
    greatest(
      public.kilos_reales_dia(p_fecha, pl.codigo_plu) - public.kilos_vendidos_dia(p_fecha, pl.codigo_plu),
      0
    ) as real_kg,
    pl.proyectado - greatest(
      public.kilos_reales_dia(p_fecha, pl.codigo_plu) - public.kilos_vendidos_dia(p_fecha, pl.codigo_plu),
      0
    ) as desfase,
    case when pl.proyectado > 0
      then least(round((
        greatest(
          public.kilos_reales_dia(p_fecha, pl.codigo_plu) - public.kilos_vendidos_dia(p_fecha, pl.codigo_plu),
          0
        ) / pl.proyectado
      ) * 100, 1), 999)
      else 0 end as avance_pct,
    pd.updated_at as proyeccion_updated_at
  from public.proyeccion_dia_lineas pl
  join public.proyeccion_dia pd on pd.fecha = pl.fecha
  where pl.fecha = v_proy
  order by pl.nombre;
end $$;

grant execute on function public.dia_disponibilidad(date) to authenticated;
