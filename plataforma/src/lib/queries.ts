import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { enlaceApiKey, isDemoMode } from "@/lib/demo-mode";
import {
  demoMeFromAuth,
  getDemoAuth,
  getDemoConfigPago,
  getDemoPedidoDetail,
  listDemoComprobantes,
  listDemoPedidos,
  listDemoUsers,
  upsertEnlacePedidoIntoDemo,
} from "@/lib/demo-store";
import type { AppRole, Comprobante, Evento, Pedido, PedidoLinea, PedidoStatus } from "./pedidos";

export type PedidoDetail = {
  pedido: Pedido;
  lineas: PedidoLinea[];
  comprobantes: Comprobante[];
  eventos: Evento[];
};

async function fetchEnlaceDemoPedidos(): Promise<Pedido[]> {
  try {
    const res = await fetch("/api/enlace/pedidos", {
      headers: { "X-Enlace-Secret": enlaceApiKey() },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { pedidos?: Pedido[] };
    return data.pedidos ?? [];
  } catch {
    return [];
  }
}

async function fetchEnlaceDemoPedidoDetail(id: string): Promise<PedidoDetail | null> {
  try {
    const res = await fetch(`/api/enlace/pedidos/${id}`, {
      headers: { "X-Enlace-Secret": enlaceApiKey() },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as PedidoDetail & { ok?: boolean };
    if (!data.pedido) return null;
    return {
      pedido: data.pedido,
      lineas: data.lineas ?? [],
      comprobantes: data.comprobantes ?? [],
      eventos: data.eventos ?? [],
    };
  } catch {
    return null;
  }
}

/** Trae pedidos del bot (archivo servidor) y los mete en localStorage demo. */
async function syncEnlacePedidosIntoDemo(): Promise<void> {
  const enlace = await fetchEnlaceDemoPedidos();
  const localIds = new Set(listDemoPedidos("all").map((p) => p.id));
  const missing = enlace.filter((p) => !localIds.has(p.id));
  await Promise.all(
    missing.map(async (p) => {
      const detail = await fetchEnlaceDemoPedidoDetail(p.id);
      if (detail) upsertEnlacePedidoIntoDemo(detail);
    }),
  );
}

export type Me = {
  userId: string;
  email: string;
  fullName: string;
  codigoOperario: string | null;
  role: AppRole | null;
  active: boolean;
};

export type CatalogoCorte = {
  codigo_plu: string;
  nombre: string;
  unidad: "KG" | "UND";
  precio: number;
  stock: number;
  reserved: number;
  disponible: number;
  updated_at: string;
  precio_updated_at?: string;
};

export type CatalogoServicio = {
  codigo: string;
  nombre: string;
  precio_por_kg: number;
  updated_at: string;
};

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

export const meQueryOptions = queryOptions({
  queryKey: ["me"],
  staleTime: 30_000,
  queryFn: async (): Promise<Me | null> => {
    // Sesión vive en localStorage del navegador: en SSR no hay usuario.
    if (typeof window === "undefined") return null;
    if (isDemoMode()) {
      const auth = getDemoAuth();
      return auth ? demoMeFromAuth(auth) : null;
    }
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) return null;
    const [profileRes, roleRes] = await Promise.all([
      supabase.from("profiles").select("full_name, active, codigo_operario").eq("id", user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
    ]);
    return {
      userId: user.id,
      email: user.email ?? "",
      fullName: profileRes.data?.full_name || user.email || "",
      codigoOperario: profileRes.data?.codigo_operario ?? null,
      role: roleRes.data?.role ?? null,
      active: profileRes.data?.active ?? false,
    };
  },
});

export const catalogoQueryOptions = queryOptions({
  queryKey: ["catalogo-cortes"],
  staleTime: 15_000,
  queryFn: async (): Promise<CatalogoCorte[]> => {
    if (isDemoMode()) {
      const { CATALOGO } = await import("@/lib/pedidos");
      const { demoGetPreciosMeta, demoDiaDisponibilidad } = await import("@/lib/proyeccion-demo");
      const meta = demoGetPreciosMeta();
      const disp = new Map(demoDiaDisponibilidad().map((r) => [r.codigo_plu, r.disponible]));
      return CATALOGO.map((c) => {
        const precio = meta.precios[c.codigo_plu] ?? c.precio;
        const disponible = disp.get(c.codigo_plu) ?? 0;
        return {
          codigo_plu: c.codigo_plu,
          nombre: c.nombre,
          unidad: c.unidad,
          precio,
          stock: disponible,
          reserved: 0,
          disponible,
          updated_at: meta.updatedAt,
          precio_updated_at: meta.updatedAt,
        };
      });
    }
    const { data, error } = await supabase.from("catalogo_cortes").select("*").order("nombre");
    if (error) throw error;
    const dispRes = await supabase.rpc("dia_disponibilidad");
    const disp = new Map((dispRes.data ?? []).map((r) => [r.codigo_plu, Number(r.disponible)]));
    const hasProy = !dispRes.error && (dispRes.data?.length ?? 0) > 0;
    return (data ?? []).map((c) => ({
      ...c,
      // Comercial vende sobre proyección; sin proyección → 0
      disponible: hasProy ? (disp.get(c.codigo_plu) ?? 0) : 0,
    }));
  },
});

export const serviciosQueryOptions = queryOptions({
  queryKey: ["catalogo-servicios"],
  staleTime: 15_000,
  queryFn: async (): Promise<CatalogoServicio[]> => {
    if (isDemoMode()) {
      const { demoGetServicios } = await import("@/lib/proyeccion-demo");
      return demoGetServicios();
    }
    const { data, error } = await supabase.from("catalogo_servicios").select("*").order("codigo");
    if (error) throw error;
    return data ?? [];
  },
});

export type RutaRow = {
  id: string;
  nombre: string;
  ciudades: string[];
  created_at: string;
  updated_at: string;
};

export const rutasQueryOptions = queryOptions({
  queryKey: ["rutas"],
  staleTime: 15_000,
  queryFn: async (): Promise<RutaRow[]> => {
    if (isDemoMode()) {
      const { demoListRutas } = await import("@/lib/rutas-demo");
      return demoListRutas();
    }
    const { data, error } = await supabase.from("rutas").select("*").order("nombre");
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      nombre: r.nombre,
      ciudades: r.ciudades ?? [],
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
  },
});

export const diaDisponibilidadQueryOptions = queryOptions({
  queryKey: ["dia-disponibilidad"],
  staleTime: 5_000,
  refetchInterval: isDemoMode() ? 5_000 : false,
  queryFn: async (): Promise<DiaDisponibilidadRow[]> => {
    if (isDemoMode()) {
      const { demoDiaDisponibilidad } = await import("@/lib/proyeccion-demo");
      return demoDiaDisponibilidad();
    }
    const { data, error } = await supabase.rpc("dia_disponibilidad");
    if (error) throw error;
    return (data ?? []).map((r) => ({
      ...r,
      unidad: r.unidad as "KG" | "UND",
    }));
  },
});

/** Route guard: only the listed roles (general always allowed) may enter. */
export async function requireRole(queryClient: QueryClient, allowed: AppRole[]) {
  // Evita redirect a /login en SSR (perdería la sesión al refrescar).
  if (typeof window === "undefined") {
    return {
      userId: "ssr",
      email: "",
      fullName: "",
      codigoOperario: null,
      role: (allowed[0] ?? "general") as AppRole,
      active: true,
    };
  }
  const me = await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 });
  if (!me) throw redirect({ to: "/login" });
  if (!me.role || !me.active) throw redirect({ to: "/unauthorized" });
  if (me.role !== "general" && !allowed.includes(me.role)) throw redirect({ to: "/unauthorized" });
  return me;
}

export function pedidosQueryOptions(statuses: PedidoStatus[] | "all") {
  const key = statuses === "all" ? "all" : [...statuses].sort().join(",");
  return queryOptions({
    queryKey: ["pedidos", key],
    refetchInterval: isDemoMode() ? 5_000 : false,
    queryFn: async (): Promise<Pedido[]> => {
      if (isDemoMode()) {
        await syncEnlacePedidosIntoDemo();
        return listDemoPedidos(statuses);
      }
      let q = supabase.from("pedidos").select("*").order("created_at", { ascending: false }).limit(1000);
      if (statuses !== "all") q = q.in("status", statuses);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function pedidoQueryOptions(id: string) {
  return queryOptions({
    queryKey: ["pedido", id],
    queryFn: async (): Promise<PedidoDetail | null> => {
      if (isDemoMode()) {
        const local = getDemoPedidoDetail(id);
        if (local) return local;
        const remote = await fetchEnlaceDemoPedidoDetail(id);
        if (remote) return upsertEnlacePedidoIntoDemo(remote);
        return null;
      }
      const { data: pedido, error } = await supabase.from("pedidos").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!pedido) return null;
      const [lineas, comprobantes, eventos] = await Promise.all([
        supabase.from("pedido_lineas").select("*").eq("pedido_id", id).order("orden"),
        supabase.from("pedido_comprobantes").select("*").eq("pedido_id", id).order("recibido_at", { ascending: false }),
        supabase.from("pedido_eventos").select("*").eq("pedido_id", id).order("created_at", { ascending: true }),
      ]);
      if (lineas.error) throw lineas.error;
      if (eventos.error) throw eventos.error;
      return {
        pedido,
        lineas: lineas.data ?? [],
        comprobantes: comprobantes.data ?? [],
        eventos: eventos.data ?? [],
      };
    },
  });
}

export const comprobantesStatsQueryOptions = queryOptions({
  queryKey: ["pedidos", "comprobantes-stats"],
  queryFn: async () => {
    if (isDemoMode()) return listDemoComprobantes();
    const { data, error } = await supabase.from("pedido_comprobantes").select("resultado, recibido_at").limit(5000);
    if (error) throw error;
    return data ?? [];
  },
});

export type LineaStatsRow = {
  pedido_id: string;
  nombre: string;
  unidad: string;
  cantidad: number;
  cantidad_real: number | null;
};

/** Líneas para gráficas de kg por corte (Admin). */
export const lineasStatsQueryOptions = queryOptions({
  queryKey: ["pedido-lineas", "stats"],
  staleTime: 60_000,
  queryFn: async (): Promise<LineaStatsRow[]> => {
    if (isDemoMode()) {
      const { listDemoPedidos, getDemoPedidoDetail } = await import("@/lib/demo-store");
      const rows: LineaStatsRow[] = [];
      for (const p of listDemoPedidos("all")) {
        const d = getDemoPedidoDetail(p.id);
        for (const l of d?.lineas ?? []) {
          rows.push({
            pedido_id: p.id,
            nombre: l.nombre,
            unidad: l.unidad,
            cantidad: l.cantidad,
            cantidad_real: l.cantidad_real,
          });
        }
      }
      return rows;
    }
    const { data, error } = await supabase
      .from("pedido_lineas")
      .select("pedido_id, nombre, unidad, cantidad, cantidad_real")
      .limit(20000);
    if (error) throw error;
    return (data ?? []) as LineaStatsRow[];
  },
});

export const configPagoQueryOptions = queryOptions({
  queryKey: ["config-pago"],
  queryFn: async () => {
    if (isDemoMode()) return getDemoConfigPago();
    const { data, error } = await supabase.from("config_pago").select("*").eq("id", 1).maybeSingle();
    if (error) throw error;
    return data;
  },
});

export type UserRow = {
  id: string;
  full_name: string;
  email: string | null;
  active: boolean;
  created_at: string;
  codigo_operario: string | null;
  role: AppRole | null;
};

export const usersQueryOptions = queryOptions({
  queryKey: ["users"],
  queryFn: async (): Promise<UserRow[]> => {
    if (isDemoMode()) {
      return listDemoUsers().map((u) => ({ ...u, codigo_operario: u.codigo_operario ?? null }));
    }
    const [profiles, roles] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at"),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    if (profiles.error) throw profiles.error;
    const roleMap = new Map((roles.data ?? []).map((r) => [r.user_id, r.role]));
    return (profiles.data ?? []).map((p) => ({
      ...p,
      codigo_operario: p.codigo_operario ?? null,
      role: roleMap.get(p.id) ?? null,
    }));
  },
});

export const despostadoresActivosQueryOptions = queryOptions({
  queryKey: ["users", "despostadores-activos"],
  staleTime: 30_000,
  queryFn: async (): Promise<UserRow[]> => {
    const all = await usersQueryOptions.queryFn!();
    return all.filter((u) => u.role === "carnicero" && u.active);
  },
});

export async function getSignedComprobanteUrl(path: string) {
  if (isDemoMode()) return path;
  const { data, error } = await supabase.storage.from("comprobantes").createSignedUrl(path, 60 * 30);
  if (error) throw error;
  return data.signedUrl;
}
