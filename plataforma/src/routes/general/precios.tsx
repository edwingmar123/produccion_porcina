import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { errorMessage, formatCOP } from "@/lib/pedidos";
import { demoSetPrecio, demoSetServicioPrecio } from "@/lib/proyeccion-demo";
import { catalogoQueryOptions, requireRole, serviciosQueryOptions } from "@/lib/queries";

export const Route = createFileRoute("/general/precios")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["general"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Precios · Admin" }] }),
  component: AdminPreciosPage,
});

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

function AdminPreciosPage() {
  const { me } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const catQ = useQuery(catalogoQueryOptions);
  const srvQ = useQuery(serviciosQueryOptions);
  const [draftProd, setDraftProd] = useState<Record<string, string>>({});
  const [draftSrv, setDraftSrv] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!catQ.data) return;
    setDraftProd((prev) => {
      const next = { ...prev };
      for (const c of catQ.data) {
        if (next[c.codigo_plu] == null) next[c.codigo_plu] = String(c.precio);
      }
      return next;
    });
  }, [catQ.data]);

  useEffect(() => {
    if (!srvQ.data) return;
    setDraftSrv((prev) => {
      const next = { ...prev };
      for (const s of srvQ.data) {
        if (next[s.codigo] == null) next[s.codigo] = String(s.precio_por_kg);
      }
      return next;
    });
  }, [srvQ.data]);

  const saveProd = useMutation({
    mutationFn: async ({ plu, precio }: { plu: string; precio: number }) => {
      if (isDemoMode()) {
        demoSetPrecio(plu, precio);
        return;
      }
      const { error } = await supabase.rpc("admin_set_precio", { p_plu: plu, p_precio: precio });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Precio de producto actualizado");
      void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const saveSrv = useMutation({
    mutationFn: async ({ codigo, precio }: { codigo: string; precio: number }) => {
      if (isDemoMode()) {
        demoSetServicioPrecio(codigo, precio);
        return;
      }
      const { error } = await supabase.rpc("admin_set_servicio_precio", { p_codigo: codigo, p_precio: precio });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Precio de servicio actualizado");
      void queryClient.invalidateQueries({ queryKey: ["catalogo-servicios"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const prodUpdated = catQ.data?.[0]?.precio_updated_at ?? catQ.data?.[0]?.updated_at;
  const srvUpdated = srvQ.data?.[0]?.updated_at;

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Precios"
        description="Solo el admin ingresa y actualiza precios de productos y servicios (por kilo)."
      />
      <PageBody>
        {catQ.isLoading || srvQ.isLoading ? (
          <PageSkeleton />
        ) : (
          <div className="space-y-6">
            <Panel title="Productos">
              <p className="mb-3 text-xs text-muted-foreground">Última actualización: {formatUltima(prodUpdated)}</p>
              <div className="space-y-2">
                {(catQ.data ?? []).map((c) => (
                  <div key={c.codigo_plu} className="flex flex-wrap items-center gap-3 border-b py-2">
                    <p className="min-w-48 flex-1 font-medium">
                      <span className="mr-2 font-mono text-xs text-muted-foreground">{c.codigo_plu}</span>
                      {c.nombre}
                    </p>
                    <p className="text-xs text-muted-foreground">{c.unidad}</p>
                    <Input
                      className="h-9 w-36"
                      type="number"
                      min="0"
                      step="100"
                      value={draftProd[c.codigo_plu] ?? ""}
                      onChange={(e) => setDraftProd((d) => ({ ...d, [c.codigo_plu]: e.target.value }))}
                    />
                    <span className="w-28 text-sm tabular text-muted-foreground">
                      {formatCOP(Number(draftProd[c.codigo_plu] || 0))}
                    </span>
                    <Button
                      size="sm"
                      disabled={saveProd.isPending}
                      onClick={() => saveProd.mutate({ plu: c.codigo_plu, precio: Number(draftProd[c.codigo_plu] ?? 0) })}
                    >
                      Guardar
                    </Button>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="Servicios (valor adicional × kilo)">
              <p className="mb-3 text-xs text-muted-foreground">Última actualización: {formatUltima(srvUpdated)}</p>
              <div className="space-y-2">
                {(srvQ.data ?? []).map((s) => (
                  <div key={s.codigo} className="flex flex-wrap items-center gap-3 border-b py-2">
                    <p className="min-w-48 flex-1 font-medium">
                      <span className="mr-2 font-mono text-xs text-muted-foreground">{s.codigo}</span>
                      {s.nombre}
                    </p>
                    <Input
                      className="h-9 w-36"
                      type="number"
                      min="0"
                      step="50"
                      value={draftSrv[s.codigo] ?? ""}
                      onChange={(e) => setDraftSrv((d) => ({ ...d, [s.codigo]: e.target.value }))}
                    />
                    <span className="w-28 text-sm tabular text-muted-foreground">
                      {formatCOP(Number(draftSrv[s.codigo] || 0))}/kg
                    </span>
                    <Button
                      size="sm"
                      disabled={saveSrv.isPending}
                      onClick={() => saveSrv.mutate({ codigo: s.codigo, precio: Number(draftSrv[s.codigo] ?? 0) })}
                    >
                      Guardar
                    </Button>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}
