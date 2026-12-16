import { PRODUCTOS_REALES, SERVICIOS_REALES } from "@/lib/catalogo-real";

const KEY = "porcicola-demo-proyeccion-v1";

export type DiaDisponibilidadRow = {
  fecha_ops: string;
  fecha_proyeccion: string;
  codigo_plu: string;
  nombre: string;
  unidad: "KG" | "UND";
  existen: number;
  desposte: number;
  proyectado: number;
  vendido: number;
  disponible: number;
  real_kg: number;
  desfase: number;
  avance_pct: number;
  proyeccion_updated_at: string;
};

type ProyLinea = {
  codigo_plu: string;
  nombre: string;
  unidad: "KG" | "UND";
  existen: number;
  desposte: number;
  proyectado: number;
};

type DemoProyeccion = {
  precios: Record<string, number>;
  preciosUpdatedAt: string;
  servicios: Record<string, number>;
  serviciosUpdatedAt: string;
  proyecciones: Record<string, { updated_at: string; lineas: ProyLinea[] }>;
  registros: Array<{ id: string; fecha: string; codigo_plu: string; kilos: number; created_at: string }>;
  vendido: Array<{ fecha: string; codigo_plu: string; cantidad: number; pedido_id: string }>;
};

function todayBogota() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}

function nowIso() {
  return new Date().toISOString();
}

function seed(): DemoProyeccion {
  const t = nowIso();
  const precios: Record<string, number> = {};
  for (const p of PRODUCTOS_REALES) precios[p.codigo_plu] = p.precio;
  const servicios: Record<string, number> = {};
  for (const s of SERVICIOS_REALES) servicios[s.codigo] = s.precio_por_kg;
  const fecha = todayBogota();
  const lineas: ProyLinea[] = PRODUCTOS_REALES.map((p) => {
    const existen = p.unidad === "KG" ? 50 + Math.round(Math.random() * 200) : 20;
    const desposte = p.unidad === "KG" ? 100 + Math.round(Math.random() * 400) : 10;
    return {
      codigo_plu: p.codigo_plu,
      nombre: p.nombre,
      unidad: p.unidad,
      existen,
      desposte,
      proyectado: existen + desposte,
    };
  });
  return {
    precios,
    preciosUpdatedAt: t,
    servicios,
    serviciosUpdatedAt: t,
    proyecciones: { [fecha]: { updated_at: t, lineas } },
    registros: [],
    vendido: [],
  };
}

function read(): DemoProyeccion {
  if (typeof window === "undefined") return seed();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const s = seed();
      localStorage.setItem(KEY, JSON.stringify(s));
      return s;
    }
    return JSON.parse(raw) as DemoProyeccion;
  } catch {
    const s = seed();
    localStorage.setItem(KEY, JSON.stringify(s));
    return s;
  }
}

function write(d: DemoProyeccion) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(d));
}

export function demoFechaOps(ts?: string) {
  if (!ts) return todayBogota();
  return new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}

export function demoProyeccionFechaActiva(fecha = todayBogota()) {
  const d = read();
  if (d.proyecciones[fecha]) return fecha;
  const keys = Object.keys(d.proyecciones).filter((k) => k <= fecha).sort();
  return keys[keys.length - 1] ?? null;
}

export function demoGetServicios() {
  const d = read();
  return SERVICIOS_REALES.map((s) => ({
    codigo: s.codigo,
    nombre: s.nombre,
    precio_por_kg: d.servicios[s.codigo] ?? s.precio_por_kg,
    updated_at: d.serviciosUpdatedAt,
  }));
}

export function demoSetPrecio(plu: string, precio: number) {
  const d = read();
  d.precios[plu] = precio;
  d.preciosUpdatedAt = nowIso();
  write(d);
  return d.preciosUpdatedAt;
}

export function demoSetServicioPrecio(codigo: string, precio: number) {
  const d = read();
  d.servicios[codigo] = precio;
  d.serviciosUpdatedAt = nowIso();
  write(d);
  return d.serviciosUpdatedAt;
}

export function demoGetPreciosMeta() {
  const d = read();
  return { precios: d.precios, updatedAt: d.preciosUpdatedAt, serviciosUpdatedAt: d.serviciosUpdatedAt };
}

export function demoUpsertProyeccion(fecha: string, lineas: ProyLinea[]) {
  const d = read();
  d.proyecciones[fecha] = { updated_at: nowIso(), lineas };
  write(d);
  return d.proyecciones[fecha];
}

export function demoGetProyeccion(fecha = todayBogota()) {
  const d = read();
  const activa = demoProyeccionFechaActiva(fecha);
  if (!activa) return null;
  return { fecha: activa, ...d.proyecciones[activa]! };
}

export function demoRegistrarReal(codigo_plu: string, kilos: number, fecha = todayBogota()) {
  if (!(kilos > 0)) throw new Error("Los kilos deben ser mayores a 0");
  const d = read();
  d.registros.push({
    id: crypto.randomUUID(),
    fecha,
    codigo_plu,
    kilos,
    created_at: nowIso(),
  });
  write(d);
}

export function demoAddVendido(pedidoId: string, lineas: Array<{ codigo_plu: string; cantidad: number }>, verifiedAt: string) {
  const d = read();
  const fecha = demoFechaOps(verifiedAt);
  d.vendido = d.vendido.filter((v) => v.pedido_id !== pedidoId);
  for (const l of lineas) {
    d.vendido.push({ fecha, codigo_plu: l.codigo_plu, cantidad: l.cantidad, pedido_id: pedidoId });
  }
  write(d);
}

export function demoRemoveVendido(pedidoId: string) {
  const d = read();
  d.vendido = d.vendido.filter((v) => v.pedido_id !== pedidoId);
  write(d);
}

export function demoCheckDisponible(
  lineas: Array<{ codigo_plu: string; nombre?: string; cantidad: number }>,
): { ok: true } | { ok: false; message: string } {
  const rows = demoDiaDisponibilidad();
  const byPlu = new Map(rows.map((r) => [r.codigo_plu, r]));
  const need = new Map<string, { nombre: string; qty: number }>();
  for (const l of lineas) {
    const cur = need.get(l.codigo_plu) ?? { nombre: l.nombre ?? l.codigo_plu, qty: 0 };
    cur.qty += Number(l.cantidad);
    need.set(l.codigo_plu, cur);
  }
  for (const [plu, n] of need) {
    const row = byPlu.get(plu);
    if (!row) {
      return { ok: false, message: `El producto ${n.nombre} no está en la proyección activa` };
    }
    if (n.qty > row.disponible + 0.0001) {
      return {
        ok: false,
        message: `No hay suficiente disponible de ${row.nombre} (disponible ${row.disponible}, pedido ${n.qty})`,
      };
    }
  }
  return { ok: true };
}

export function demoDiaDisponibilidad(fecha = todayBogota()): DiaDisponibilidadRow[] {
  const d = read();
  const proyFecha = demoProyeccionFechaActiva(fecha);
  if (!proyFecha) return [];
  const proy = d.proyecciones[proyFecha]!;
  return proy.lineas.map((pl) => {
    const vendido = d.vendido
      .filter((v) => v.fecha === fecha && v.codigo_plu === pl.codigo_plu)
      .reduce((s, v) => s + v.cantidad, 0);
    const regs = d.registros
      .filter((r) => r.fecha === fecha && r.codigo_plu === pl.codigo_plu)
      .reduce((s, r) => s + r.kilos, 0);
    const real_kg = pl.existen + regs;
    const disponible = Math.max(pl.proyectado - vendido, 0);
    const desfase = pl.proyectado - real_kg;
    const avance_pct = pl.proyectado > 0 ? Math.min(Math.round((real_kg / pl.proyectado) * 1000) / 10, 999) : 0;
    return {
      fecha_ops: fecha,
      fecha_proyeccion: proyFecha,
      codigo_plu: pl.codigo_plu,
      nombre: pl.nombre,
      unidad: pl.unidad,
      existen: pl.existen,
      desposte: pl.desposte,
      proyectado: pl.proyectado,
      vendido,
      disponible,
      real_kg,
      desfase,
      avance_pct,
      proyeccion_updated_at: proy.updated_at,
    };
  });
}
