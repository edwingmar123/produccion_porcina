import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import { DiaDisponibilidadPanel } from "@/components/ops/dia-disponibilidad-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { errorMessage, formatCantidad } from "@/lib/pedidos";
import {
  demoGetInventarioRealKg,
  demoGetPorcentajesCanal,
  demoGetProyeccion,
  demoUpsertProyeccion,
} from "@/lib/proyeccion-demo";
import { catalogoQueryOptions, requireRole } from "@/lib/queries";
import {
  defaultPorcentajeCanal,
  kgDesdePorcentaje,
  totalIngresadoKg,
} from "@/lib/rendimiento-canal";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/general/proyeccion")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["general"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Proyección · Admin" }] }),
  component: ProyeccionPage,
});

type DraftRow = {
  codigo_plu: string;
  nombre: string;
  unidad: "KG" | "UND";
  porcentaje: string;
  existen: string;
  desposte: string;
  proyectado: string;
};

function todayBogota() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}

function formatUltima(iso: string | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}

/**
 * Existen = inventario real (ya en la fila).
 * DESPOSTE (kg) = total ingresado × % canal.
 * PROYE = Existen + DESPOSTE.
 */
function syncDesposteYProye(rows: DraftRow[], totalKg: number): DraftRow[] {
  return rows.map((r) => {
    const existen = Number(r.existen) || 0;
    if (r.unidad !== "KG") {
      const desposte = Number(r.desposte) || 0;
      return { ...r, proyectado: String(round4(existen + desposte)) };
    }
    const desposte = kgDesdePorcentaje(totalKg, Number(r.porcentaje) || 0);
    return {
      ...r,
      desposte: String(desposte),
      proyectado: String(round4(existen + desposte)),
    };
  });
}

async function fetchInventarioRealKg(fecha: string): Promise<Record<string, number>> {
  if (isDemoMode()) return demoGetInventarioRealKg(fecha);
  const { data, error } = await supabase
    .from("inventario_real_registros")
    .select("codigo_plu, kilos")
    .eq("fecha", fecha);
  if (error) throw error;
  const out: Record<string, number> = {};
  for (const r of data ?? []) {
    out[r.codigo_plu] = (out[r.codigo_plu] ?? 0) + Number(r.kilos);
  }
  return out;
}

function ProyeccionPage() {
  const { me } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const catQ = useQuery(catalogoQueryOptions);
  const [fecha, setFecha] = useState(todayBogota());
  const [canales, setCanales] = useState("0");
  const [pesoPromedio, setPesoPromedio] = useState("0");
  const [draft, setDraft] = useState<DraftRow[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();

  const totalKg = useMemo(
    () => totalIngresadoKg(Number(canales), Number(pesoPromedio)),
    [canales, pesoPromedio],
  );

  const sumaPct = useMemo(
    () => draft.reduce((s, r) => s + (r.unidad === "KG" ? Number(r.porcentaje) || 0 : 0), 0),
    [draft],
  );

  const loadExisting = useMutation({
    mutationFn: async (f: string) => {
      const inventarioKg = await fetchInventarioRealKg(f);
      if (isDemoMode()) {
        const proy = demoGetProyeccion(f);
        const pctDefaults = demoGetPorcentajesCanal();
        return { proy, pctDefaults, inventarioKg };
      }
      const { data: cab } = await supabase.from("proyeccion_dia").select("*").eq("fecha", f).maybeSingle();
      const { data: catPct } = await supabase.from("catalogo_cortes").select("codigo_plu, porcentaje_canal");
      const pctDefaults: Record<string, number> = {};
      for (const c of catPct ?? []) {
        pctDefaults[c.codigo_plu] = Number(c.porcentaje_canal) || 0;
      }
      if (!cab) {
        const { data: last } = await supabase
          .from("proyeccion_dia")
          .select("*")
          .lte("fecha", f)
          .order("fecha", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!last) return { proy: null, pctDefaults, inventarioKg };
        const { data: lineas } = await supabase.from("proyeccion_dia_lineas").select("*").eq("fecha", last.fecha);
        return {
          proy: {
            fecha: last.fecha,
            updated_at: last.updated_at,
            canales: Number(last.canales) || 0,
            peso_promedio_canal: Number(last.peso_promedio_canal) || 0,
            lineas: lineas ?? [],
          },
          pctDefaults,
          inventarioKg,
        };
      }
      const { data: lineas } = await supabase.from("proyeccion_dia_lineas").select("*").eq("fecha", f);
      return {
        proy: {
          fecha: cab.fecha,
          updated_at: cab.updated_at,
          canales: Number(cab.canales) || 0,
          peso_promedio_canal: Number(cab.peso_promedio_canal) || 0,
          lineas: lineas ?? [],
        },
        pctDefaults,
        inventarioKg,
      };
    },
    onSuccess: ({ proy, pctDefaults, inventarioKg }) => {
      const catalog = catQ.data ?? [];
      if (!proy) {
        const rows: DraftRow[] = catalog.map((c) => ({
          codigo_plu: c.codigo_plu,
          nombre: c.nombre,
          unidad: c.unidad,
          porcentaje: String(pctDefaults[c.codigo_plu] ?? defaultPorcentajeCanal(c.codigo_plu, c.unidad)),
          existen: String(inventarioKg[c.codigo_plu] ?? 0),
          desposte: "0",
          proyectado: "0",
        }));
        setCanales("0");
        setPesoPromedio("0");
        setDraft(syncDesposteYProye(rows, 0));
        setUpdatedAt(undefined);
        return;
      }
      setUpdatedAt(proy.updated_at);
      const nCanales = Number(proy.canales ?? 0);
      const nPeso = Number(proy.peso_promedio_canal ?? 0);
      setCanales(String(nCanales));
      setPesoPromedio(String(nPeso));
      const byPlu = new Map(proy.lineas.map((l) => [l.codigo_plu, l]));
      const rows: DraftRow[] = catalog.map((c) => {
        const l = byPlu.get(c.codigo_plu) as { porcentaje_canal?: number; desposte?: number } | undefined;
        const pct =
          l?.porcentaje_canal != null
            ? Number(l.porcentaje_canal)
            : (pctDefaults[c.codigo_plu] ?? defaultPorcentajeCanal(c.codigo_plu, c.unidad));
        return {
          codigo_plu: c.codigo_plu,
          nombre: c.nombre,
          unidad: c.unidad,
          porcentaje: String(pct),
          // Existen = real de inventario (no el valor viejo de la proyección)
          existen: String(inventarioKg[c.codigo_plu] ?? 0),
          desposte: String(l?.desposte ?? 0),
          proyectado: "0",
        };
      });
      setDraft(syncDesposteYProye(rows, totalIngresadoKg(nCanales, nPeso)));
    },
  });

  useEffect(() => {
    if (catQ.data) loadExisting.mutate(fecha);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catQ.data, fecha]);

  const saveM = useMutation({
    mutationFn: async () => {
      const nCanales = Number(canales) || 0;
      const nPeso = Number(pesoPromedio) || 0;
      const total = totalIngresadoKg(nCanales, nPeso);
      // Refrescar existen desde inventario al guardar
      const inventarioKg = await fetchInventarioRealKg(fecha);
      const synced = syncDesposteYProye(
        draft.map((r) => ({
          ...r,
          existen: String(inventarioKg[r.codigo_plu] ?? 0),
        })),
        total,
      );
      setDraft(synced);
      const lineas = synced.map((r) => {
        const existen = Number(r.existen) || 0;
        const porcentaje_canal = Number(r.porcentaje) || 0;
        const desposte =
          r.unidad === "KG" ? kgDesdePorcentaje(total, porcentaje_canal) : Number(r.desposte) || 0;
        const proyectado = round4(existen + desposte);
        return {
          codigo_plu: r.codigo_plu,
          nombre: r.nombre,
          unidad: r.unidad,
          existen,
          desposte,
          proyectado,
          porcentaje_canal,
        };
      });
      if (isDemoMode()) {
        const r = demoUpsertProyeccion(fecha, lineas, nCanales, nPeso);
        return r.updated_at;
      }
      const { data, error } = await supabase.rpc("admin_upsert_proyeccion", {
        p_fecha: fecha,
        p_lineas: lineas,
        p_canales: nCanales,
        p_peso_promedio_canal: nPeso,
      });
      if (error) throw error;
      return data.updated_at;
    },
    onSuccess: (ts) => {
      toast.success("Proyección guardada");
      setUpdatedAt(ts);
      void queryClient.invalidateQueries({ queryKey: ["dia-disponibilidad"] });
      void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const totals = useMemo(() => {
    return draft.reduce(
      (a, r) => {
        a.existen += Number(r.existen) || 0;
        a.desposte += Number(r.desposte) || 0;
        a.proyectado += Number(r.proyectado) || 0;
        return a;
      },
      { existen: 0, desposte: 0, proyectado: 0 },
    );
  }, [draft]);

  function setCanalesAndRecalc(value: string) {
    setCanales(value);
    const total = totalIngresadoKg(Number(value) || 0, Number(pesoPromedio) || 0);
    setDraft((rows) => syncDesposteYProye(rows, total));
  }

  function setPesoAndRecalc(value: string) {
    setPesoPromedio(value);
    const total = totalIngresadoKg(Number(canales) || 0, Number(value) || 0);
    setDraft((rows) => syncDesposteYProye(rows, total));
  }

  function patchPorcentaje(i: number, value: string) {
    setDraft((rows) =>
      syncDesposteYProye(
        rows.map((r, idx) => (idx === i ? { ...r, porcentaje: value } : r)),
        totalKg,
      ),
    );
  }

  function patchDesposteUnd(i: number, value: string) {
    setDraft((rows) =>
      rows.map((r, idx) => {
        if (idx !== i) return r;
        const existen = Number(r.existen) || 0;
        const desposte = Number(value) || 0;
        return { ...r, desposte: value, proyectado: String(round4(existen + desposte)) };
      }),
    );
  }

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Proyección del día"
        description="Existen = inventario real. DESPOSTE = total × % canal. PROYE = Existen + Desposte."
        actions={
          <div className="flex items-center gap-2">
            <Input type="date" className="h-9 w-40" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            <Button
              type="button"
              variant="outline"
              disabled={loadExisting.isPending}
              onClick={() => loadExisting.mutate(fecha)}
            >
              Actualizar Existen
            </Button>
            <Button disabled={saveM.isPending || draft.length === 0} onClick={() => saveM.mutate()}>
              Guardar proyección
            </Button>
          </div>
        }
      />
      <PageBody>
        {catQ.isLoading ? (
          <PageSkeleton />
        ) : (
          <div className="space-y-6">
            <Panel title="Ingreso de canales">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="canales">Canales que ingresan</Label>
                  <Input
                    id="canales"
                    type="number"
                    min="0"
                    step="1"
                    value={canales}
                    onChange={(e) => setCanalesAndRecalc(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="peso-prom">Peso promedio / canal (kg)</Label>
                  <Input
                    id="peso-prom"
                    type="number"
                    min="0"
                    step="0.01"
                    value={pesoPromedio}
                    onChange={(e) => setPesoAndRecalc(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Total peso ingresado</Label>
                  <p className="flex h-9 items-center text-lg font-semibold tabular-nums">
                    {formatCantidad(totalKg, "KG")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">canales × peso promedio</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Última actualización: {formatUltima(updatedAt)} · Suma de % (kg):{" "}
                <span className={cn(Math.abs(sumaPct - 100) > 0.5 && sumaPct > 0 && "text-amber-700")}>
                  {sumaPct.toFixed(2)}%
                </span>
                {sumaPct > 0 && Math.abs(sumaPct - 100) > 0.5
                  ? " (no suma 100%; revisa si aplica)"
                  : null}
              </p>
            </Panel>

            <Panel title="Editar proyección por corte">
              <p className="mb-3 text-xs text-muted-foreground">
                Totales: existen {formatCantidad(totals.existen, "KG")} · desposte{" "}
                {formatCantidad(totals.desposte, "KG")} · proyección {formatCantidad(totals.proyectado, "KG")}.{" "}
                <span className="text-foreground">Existen</span> viene del rol Inventario (solo lectura).{" "}
                <span className="text-foreground">DESPOSTE</span> = total ingresado × % canal.{" "}
                <span className="text-foreground">PROYE</span> = Existen + DESPOSTE. El % se reutiliza.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-2">Referen</th>
                      <th className="py-2 pr-2">Desc. item</th>
                      <th className="py-2 pr-2">U.M</th>
                      <th className="py-2 pr-2">% canal</th>
                      <th className="py-2 pr-2">Existen</th>
                      <th className="py-2 pr-2">DESPOSTE</th>
                      <th className="py-2">PROYE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.map((r, i) => (
                      <tr key={r.codigo_plu} className="border-b">
                        <td className="py-1.5 pr-2 font-mono text-xs">{r.codigo_plu}</td>
                        <td className="py-1.5 pr-2 font-medium">{r.nombre}</td>
                        <td className="py-1.5 pr-2">{r.unidad}</td>
                        <td className="py-1.5 pr-2">
                          <Input
                            className="h-8 w-24"
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={r.unidad === "UND"}
                            value={r.porcentaje}
                            onChange={(e) => patchPorcentaje(i, e.target.value)}
                            aria-label={`% canal ${r.nombre}`}
                          />
                        </td>
                        <td className="py-1.5 pr-2">
                          <Input
                            className="h-8 w-28 bg-muted"
                            type="text"
                            readOnly
                            value={r.existen}
                            aria-label={`Existen (inventario) ${r.nombre}`}
                            title="Lo registra el rol Inventario"
                          />
                        </td>
                        <td className="py-1.5 pr-2">
                          {r.unidad === "KG" ? (
                            <Input
                              className="h-8 w-28 bg-muted"
                              type="text"
                              readOnly
                              value={r.desposte}
                              aria-label={`Desposte ${r.nombre}`}
                              title="DESPOSTE = total ingresado × % canal"
                            />
                          ) : (
                            <Input
                              className="h-8 w-28"
                              type="number"
                              min="0"
                              step="1"
                              value={r.desposte}
                              onChange={(e) => patchDesposteUnd(i, e.target.value)}
                              aria-label={`Desposte ${r.nombre}`}
                            />
                          )}
                        </td>
                        <td className="py-1.5">
                          <Input
                            className="h-8 w-28 bg-muted"
                            type="text"
                            readOnly
                            value={r.proyectado}
                            aria-label={`Proyección ${r.nombre}`}
                            title="PROYE = Existen + DESPOSTE"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            <DiaDisponibilidadPanel title="Vista en tiempo real" />
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}
