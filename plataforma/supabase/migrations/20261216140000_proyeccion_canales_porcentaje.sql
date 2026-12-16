-- Proyección por canales: canales × peso promedio = kg ingresados;
-- cada corte tiene % del canal → desposte = total × %.

alter table public.proyeccion_dia
  add column if not exists canales numeric(14,4) not null default 0,
  add column if not exists peso_promedio_canal numeric(14,4) not null default 0;

alter table public.proyeccion_dia_lineas
  add column if not exists porcentaje_canal numeric(8,4) not null default 0;

alter table public.catalogo_cortes
  add column if not exists porcentaje_canal numeric(8,4) not null default 0;

-- Semilla inicial (editable por admin). Aprox. cortes principales; el resto queda en 0.
update public.catalogo_cortes set porcentaje_canal = v.pct
from (values
  ('1612', 22.0),  -- Pierna / pernil
  ('1611', 8.0),   -- Lomo
  ('1613', 10.0),  -- Brazo
  ('1615', 12.0),  -- Tocineta / barriguero
  ('1614', 7.0),   -- Costilla con piel
  ('1638', 0.0),   -- Costilla sin piel (alternativa; admin ajusta)
  ('1616', 6.0),   -- Espinazo
  ('1626', 5.0),   -- Cabeza
  ('1624', 4.0),   -- Empella
  ('1617', 3.0),   -- Papada
  ('1622', 3.0),   -- Hueso blanco
  ('1209', 3.0),   -- Ossobuco
  ('8', 2.0),      -- Asadura
  ('7', 2.0),      -- Menudo
  ('1621', 1.5),   -- Orejas
  ('1719', 1.5),   -- Garra
  ('1720', 1.0),   -- Trompa
  ('1721', 1.0),   -- Lengua
  ('1619', 4.0),   -- Tocino corriente
  ('1618', 0.0),
  ('1200', 4.0)    -- Cuadrante
) as v(plu, pct)
where codigo_plu = v.plu;

drop function if exists public.admin_upsert_proyeccion(date, jsonb);
drop function if exists public.admin_upsert_proyeccion(date, jsonb, numeric, numeric);

create or replace function public.admin_upsert_proyeccion(
  p_fecha date,
  p_lineas jsonb,
  p_canales numeric default 0,
  p_peso_promedio_canal numeric default 0
)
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
  v_pct numeric;
  v_canales numeric := coalesce(p_canales, 0);
  v_peso numeric := coalesce(p_peso_promedio_canal, 0);
begin
  if v_role is distinct from 'general' then
    raise exception 'Solo el admin puede editar la proyección' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(p_lineas, '[]'::jsonb)) = 0 then
    raise exception 'La proyección debe tener al menos una línea';
  end if;
  if v_canales < 0 or v_peso < 0 then
    raise exception 'Canales y peso promedio no pueden ser negativos';
  end if;

  insert into public.proyeccion_dia (fecha, updated_at, updated_by, canales, peso_promedio_canal)
  values (p_fecha, now(), auth.uid(), v_canales, v_peso)
  on conflict (fecha) do update set
    updated_at = now(),
    updated_by = auth.uid(),
    canales = excluded.canales,
    peso_promedio_canal = excluded.peso_promedio_canal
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
    v_pct := coalesce((v_item->>'porcentaje_canal')::numeric, 0);
    if v_existen < 0 or v_desposte < 0 or v_proy < 0 or v_pct < 0 then
      raise exception 'Cantidades o porcentaje negativos no permitidos en %', v_plu;
    end if;
    insert into public.proyeccion_dia_lineas (
      fecha, codigo_plu, nombre, unidad, existen, desposte, proyectado, porcentaje_canal
    )
    values (
      p_fecha, v_plu, coalesce(nullif(trim(v_item->>'nombre'),''), v_nombre),
      v_unidad, v_existen, v_desposte, v_proy, v_pct
    );
    -- Persistir % en catálogo para el próximo día
    update public.catalogo_cortes set porcentaje_canal = v_pct where codigo_plu = v_plu;
  end loop;

  select * into v_p from public.proyeccion_dia where fecha = p_fecha;
  return v_p;
end $$;

grant execute on function public.admin_upsert_proyeccion(date, jsonb, numeric, numeric) to authenticated;
