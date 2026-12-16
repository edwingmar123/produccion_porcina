import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import { DiaDisponibilidadPanel } from "@/components/ops/dia-disponibilidad-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { errorMessage, formatCantidad } from "@/lib/pedidos";
import { demoRegistrarReal } from "@/lib/proyeccion-demo";
import { catalogoQueryOptions, diaDisponibilidadQueryOptions, requireRole } from "@/lib/queries";

export const Route = createFileRoute("/inventario")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["inventario", "general"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Inventario · Porcicola Ops" }] }),
  component: InventarioPage,
});

function InventarioPage() {
  const { me } = Route.useRouteContext();
  const canEdit = me.role === "inventario";
  const queryClient = useQueryClient();
  const catQ = useQuery(catalogoQueryOptions);
  const diaQ = useQuery(diaDisponibilidadQueryOptions);
  const [plu, setPlu] = useState("");
  const [kilos, setKilos] = useState("");

  const saveM = useMutation({
    mutationFn: async () => {
      if (!canEdit) throw new Error("El admin puede ver el inventario real pero no editarlo");
      const kg = Number(kilos);
      if (!plu) throw new Error("Elige un producto");
      if (!(kg > 0)) throw new Error("Los kilos deben ser mayores a 0");
      if (isDemoMode()) {
        demoRegistrarReal(plu, kg);
        return;
      }
      const { error } = await supabase.rpc("inventario_registrar_real", {
        p_codigo_plu: plu,
        p_kilos: kg,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Peso real registrado");
      setKilos("");
      void queryClient.invalidateQueries({ queryKey: ["dia-disponibilidad"] });
      void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const row = (diaQ.data ?? []).find((r) => r.codigo_plu === plu);

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Inventario real"
        description={
          canEdit
            ? "Registra los kilos a medida que se corta y se pesa. El real del día = existen (proyección) + registros."
            : "Vista de solo lectura. El registro de pesos lo hace el rol Inventario."
        }
      />
      <PageBody>
        {catQ.isLoading ? (
          <PageSkeleton />
        ) : (
          <div className="space-y-6">
            {canEdit ? (
              <Panel title="Registrar peso">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-64 flex-1">
                    <p className="mb-1 text-xs text-muted-foreground">Producto</p>
                    <Select value={plu || undefined} onValueChange={setPlu}>
                      <SelectTrigger>
                        <SelectValue placeholder="Elegir corte" />
                      </SelectTrigger>
                      <SelectContent>
                        {(catQ.data ?? []).map((c) => (
                          <SelectItem key={c.codigo_plu} value={c.codigo_plu}>
                            <span className="font-mono text-xs text-muted-foreground">{c.codigo_plu}</span> {c.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <p className="mb-1 text-xs text-muted-foreground">Kilos</p>
                    <Input
                      className="h-9 w-32"
                      type="number"
                      min="0"
                      step="0.0001"
                      value={kilos}
                      onChange={(e) => setKilos(e.target.value)}
                    />
                  </div>
                  <Button disabled={saveM.isPending} onClick={() => saveM.mutate()}>
                    Registrar
                  </Button>
                </div>
                {row ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Hoy · proyectado {formatCantidad(row.proyectado, row.unidad)} · real actual{" "}
                    {formatCantidad(row.real_kg, row.unidad)} · desfase {formatCantidad(Math.abs(row.desfase), row.unidad)}
                    {row.desfase > 0 ? " por debajo" : row.desfase < 0 ? " por encima" : ""}
                  </p>
                ) : null}
              </Panel>
            ) : null}
            <DiaDisponibilidadPanel />
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}
