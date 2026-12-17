-- El real del día es solo lo que registra el rol Inventario (no suma "existen" de proyección).
-- Evita doble conteo ahora que Existen en proyección muestra ese inventario real.

create or replace function public.kilos_reales_dia(p_fecha date, p_plu text)
returns numeric language sql stable set search_path = public as $$
  select coalesce(
    (select sum(r.kilos) from public.inventario_real_registros r
      where r.fecha = p_fecha and r.codigo_plu = p_plu),
    0
  );
$$;
