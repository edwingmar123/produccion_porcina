import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import { DiaDisponibilidadPanel } from "@/components/ops/dia-disponibilidad-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { errorMessage, formatCantidad } from "@/lib/pedidos";
import { demoGetProyeccion, demoUpsertProyeccion } from "@/lib/proyeccion-demo";
import { catalogoQueryOptions, requireRole } from "@/lib/queries";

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

function ProyeccionPage() {
  const { me } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const catQ = useQuery(catalogoQueryOptions);
  const [fecha, setFecha] = useState(todayBogota());
  const [draft, setDraft] = useState<DraftRow[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();

  const loadExisting = useMutation({
    mutationFn: async (f: string) => {
      if (isDemoMode()) {
        return demoGetProyeccion(f);
      }
      const { data: cab } = await supabase.from("proyeccion_dia").select("*").eq("fecha", f).maybeSingle();
      if (!cab) {
        const { data: last } = await supabase
          .from("proyeccion_dia")
          .select("*")
          .lte("fecha", f)
          .order("fecha", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!last) return null;
        const { data: lineas } = await supabase.from("proyeccion_dia_lineas").select("*").eq("fecha", last.fecha);
        return { fecha: last.fecha, updated_at: last.updated_at, lineas: lineas ?? [] };
      }
      const { data: lineas } = await supabase.from("proyeccion_dia_lineas").select("*").eq("fecha", f);
      return { fecha: cab.fecha, updated_at: cab.updated_at, lineas: lineas ?? [] };
    },
    onSuccess: (proy) => {
      const catalog = catQ.data ?? [];
      if (!proy) {
        setDraft(
          catalog.map((c) => ({
            codigo_plu: c.codigo_plu,
            nombre: c.nombre,
            unidad: c.unidad,
            existen: "0",
            desposte: "0",
            proyectado: "0",
          })),
        );
        setUpdatedAt(undefined);
        return;
      }
      setUpdatedAt(proy.updated_at);
      const byPlu = new Map(proy.lineas.map((l) => [l.codigo_plu, l]));
      setDraft(
        catalog.map((c) => {
          const l = byPlu.get(c.codigo_plu);
          const existen = Number(l?.existen ?? 0);
          const desposte = Number(l?.desposte ?? 0);
          const proyectado = Number(l?.proyectado ?? existen + desposte);
          return {
            codigo_plu: c.codigo_plu,
            nombre: c.nombre,
            unidad: c.unidad,
            existen: String(existen),
            desposte: String(desposte),
            proyectado: String(proyectado),
          };
        }),
      );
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
        return {
          codigo_plu: r.codigo_plu,
          nombre: r.nombre,
          unidad: r.unidad,
          existen,
          desposte,
          proyectado,
        };
      });
      if (isDemoMode()) {
        const r = demoUpsertProyeccion(fecha, lineas);
        return r.updated_at;
      }
      const { data, error } = await supabase.rpc("admin_upsert_proyeccion", { p_fecha: fecha, p_lineas: lineas });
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

  function patch(i: number, field: "existen" | "desposte" | "proyectado", value: string) {
    setDraft((rows) =>
      rows.map((r, idx) => {
        if (idx !== i) return r;
        const next = { ...r, [field]: value };
        if (field === "existen" || field === "desposte") {
          const existen = Number(field === "existen" ? value : next.existen) || 0;
          const desposte = Number(field === "desposte" ? value : next.desposte) || 0;
          next.proyectado = String(existen + desposte);
        }
        return next;
      }),
    );
  }

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Proyección del día"
        description="Referencia del día para la venta comercial. Editable siempre. Si no hay proyección de hoy, se usa la última."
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
            <Panel title="Editar proyección">
              <p className="mb-3 text-xs text-muted-foreground">
                Última actualización: {formatUltima(updatedAt)} · Totales: existen {formatCantidad(totals.existen, "KG")} ·
                desposte {formatCantidad(totals.desposte, "KG")} · proyectado {formatCantidad(totals.proyectado, "KG")}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-2">Referen</th>
                      <th className="py-2 pr-2">Desc. item</th>
                      <th className="py-2 pr-2">U.M</th>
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
