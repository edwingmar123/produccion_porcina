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

function applyCanalCalc(rows: DraftRow[], canales: number, pesoPromedio: number): DraftRow[] {
  const total = totalIngresadoKg(canales, pesoPromedio);
  return rows.map((r) => {
    if (r.unidad !== "KG") {
      const existen = Number(r.existen) || 0;
      const desposte = Number(r.desposte) || 0;
      return { ...r, proyectado: String(round4(existen + desposte)) };
    }
    const pct = Number(r.porcentaje) || 0;
    const desposte = kgDesdePorcentaje(total, pct);
    const existen = Number(r.existen) || 0;
    return {
      ...r,
      desposte: String(desposte),
      proyectado: String(round4(existen + desposte)),
    };
  });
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
      if (isDemoMode()) {
        const proy = demoGetProyeccion(f);
        const pctDefaults = demoGetPorcentajesCanal();
        return { proy, pctDefaults };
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
        if (!last) return { proy: null, pctDefaults };
        const { data: lineas } = await supabase.from("proyeccion_dia_lineas").select("*").eq("fecha", last.fecha);
        return {
          proy: {
            fecha: last.fecha,
            updated_at: last.updated_at,
            canales: Number((last as { canales?: number }).canales) || 0,
            peso_promedio_canal: Number((last as { peso_promedio_canal?: number }).peso_promedio_canal) || 0,
            lineas: lineas ?? [],
          },
          pctDefaults,
        };
      }
      const { data: lineas } = await supabase.from("proyeccion_dia_lineas").select("*").eq("fecha", f);
      return {
        proy: {
          fecha: cab.fecha,
          updated_at: cab.updated_at,
          canales: Number((cab as { canales?: number }).canales) || 0,
          peso_promedio_canal: Number((cab as { peso_promedio_canal?: number }).peso_promedio_canal) || 0,
          lineas: lineas ?? [],
        },
        pctDefaults,
      };
    },
    onSuccess: ({ proy, pctDefaults }) => {
      const catalog = catQ.data ?? [];
      if (!proy) {
        const rows: DraftRow[] = catalog.map((c) => ({
          codigo_plu: c.codigo_plu,
          nombre: c.nombre,
          unidad: c.unidad,
          porcentaje: String(pctDefaults[c.codigo_plu] ?? defaultPorcentajeCanal(c.codigo_plu, c.unidad)),
          existen: "0",
          desposte: "0",
          proyectado: "0",
        }));
        setCanales("0");
        setPesoPromedio("0");
        setDraft(rows);
        setUpdatedAt(undefined);
        return;
      }
      setUpdatedAt(proy.updated_at);
      setCanales(String(proy.canales ?? 0));
      setPesoPromedio(String(proy.peso_promedio_canal ?? 0));
      const byPlu = new Map(proy.lineas.map((l) => [l.codigo_plu, l]));
      const rows: DraftRow[] = catalog.map((c) => {
        const l = byPlu.get(c.codigo_plu) as
          | {
              existen?: number;
              desposte?: number;
              proyectado?: number;
              porcentaje_canal?: number;
            }
          | undefined;
        const existen = Number(l?.existen ?? 0);
        const desposte = Number(l?.desposte ?? 0);
        const proyectado = Number(l?.proyectado ?? existen + desposte);
        const pct =
          l?.porcentaje_canal != null
            ? Number(l.porcentaje_canal)
            : (pctDefaults[c.codigo_plu] ?? defaultPorcentajeCanal(c.codigo_plu, c.unidad));
        return {
          codigo_plu: c.codigo_plu,
          nombre: c.nombre,
          unidad: c.unidad,
          porcentaje: String(pct),
          existen: String(existen),
          desposte: String(desposte),
          proyectado: String(proyectado),
        };
      });
      setDraft(rows);
    },
  });

  useEffect(() => {
    if (catQ.data) loadExisting.mutate(fecha);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catQ.data, fecha]);

  const saveM = useMutation({
    mutationFn: async () => {
      const lineas = draft.map((r) => {
        const existen = Number(r.existen) || 0;
        const desposte = Number(r.desposte) || 0;
        const proyectado = Number(r.proyectado) || existen + desposte;
        const porcentaje_canal = Number(r.porcentaje) || 0;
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
      const nCanales = Number(canales) || 0;
      const nPeso = Number(pesoPromedio) || 0;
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
    setDraft((rows) => applyCanalCalc(rows, Number(value) || 0, Number(pesoPromedio) || 0));
  }

  function setPesoAndRecalc(value: string) {
    setPesoPromedio(value);
    setDraft((rows) => applyCanalCalc(rows, Number(canales) || 0, Number(value) || 0));
  }

  function patch(
    i: number,
    field: "existen" | "desposte" | "proyectado" | "porcentaje",
    value: string,
  ) {
    setDraft((rows) => {
      const next = rows.map((r, idx) => {
        if (idx !== i) return r;
        return { ...r, [field]: value };
      });
      if (field === "porcentaje") {
        return applyCanalCalc(next, Number(canales) || 0, Number(pesoPromedio) || 0);
      }
      return next.map((r, idx) => {
        if (idx !== i) return r;
        if (field === "existen" || field === "desposte") {
          const existen = Number(field === "existen" ? value : r.existen) || 0;
          const desposte = Number(field === "desposte" ? value : r.desposte) || 0;
          return { ...r, proyectado: String(round4(existen + desposte)) };
        }
        return r;
      });
    });
  }

  function recalcularTodo() {
    setDraft((rows) => applyCanalCalc(rows, Number(canales) || 0, Number(pesoPromedio) || 0));
  }

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Proyección del día"
        description="Canales × peso promedio = kg ingresados. Cada corte usa su % del canal para proyectar el desposte."
        actions={
          <div className="flex items-center gap-2">
            <Input type="date" className="h-9 w-40" value={fecha} onChange={(e) => setFecha(e.target.value)} />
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
              <div className="grid gap-4 sm:grid-cols-4">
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
                <div className="flex items-end">
                  <Button type="button" variant="outline" className="w-full" onClick={recalcularTodo}>
                    Recalcular desposte
                  </Button>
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
                {formatCantidad(totals.desposte, "KG")} · proyectado {formatCantidad(totals.proyectado, "KG")}.
                El % se guarda y se reutiliza en días siguientes. En und el % no aplica (se deja manual).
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
                            onChange={(e) => patch(i, "porcentaje", e.target.value)}
                          />
                        </td>
                        <td className="py-1.5 pr-2">
                          <Input
                            className="h-8 w-28"
                            type="number"
                            min="0"
                            step="0.0001"
                            value={r.existen}
                            onChange={(e) => patch(i, "existen", e.target.value)}
                          />
                        </td>
                        <td className="py-1.5 pr-2">
                          <Input
                            className="h-8 w-28"
                            type="number"
                            min="0"
                            step="0.0001"
                            value={r.desposte}
                            onChange={(e) => patch(i, "desposte", e.target.value)}
                          />
                        </td>
                        <td className="py-1.5">
                          <Input
                            className="h-8 w-28"
                            type="number"
                            min="0"
                            step="0.0001"
                            value={r.proyectado}
                            onChange={(e) => patch(i, "proyectado", e.target.value)}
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
