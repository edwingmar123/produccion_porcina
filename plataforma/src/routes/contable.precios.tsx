import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage, formatCOP } from "@/lib/pedidos";
import { catalogoQueryOptions, requireRole } from "@/lib/queries";

export const Route = createFileRoute("/contable/precios")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["contable", "general"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Precios · Contable" }] }),
  component: PreciosPage,
});

function PreciosPage() {
  const { me } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const q = useQuery(catalogoQueryOptions);
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!q.data) return;
    setDraft((prev) => {
      const next = { ...prev };
      for (const c of q.data) {
        if (next[c.codigo_plu] == null) next[c.codigo_plu] = String(c.precio);
      }
      return next;
    });
  }, [q.data]);

  const saveM = useMutation({
    mutationFn: async ({ plu, precio }: { plu: string; precio: number }) => {
      const { error } = await supabase.rpc("contable_set_precio", { p_plu: plu, p_precio: precio });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Precio actualizado");
      void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <RoleLayout me={me}>
      <PageHeader title="Precios" description="Solo Contable actualiza precios. Comercial los ve fijos al crear el pedido." />
      <PageBody>
        {q.isLoading ? (
          <PageSkeleton />
        ) : (
          <Panel title="Catálogo">
            <div className="space-y-2">
              {(q.data ?? []).map((c) => (
                <div key={c.codigo_plu} className="flex flex-wrap items-center gap-3 border-b py-2">
                  <p className="min-w-40 flex-1 font-medium">{c.nombre}</p>
                  <p className="text-xs text-muted-foreground">{c.unidad}</p>
                  <Input
                    className="h-9 w-36"
                    type="number"
                    min="0"
                    step="100"
                    value={draft[c.codigo_plu] ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, [c.codigo_plu]: e.target.value }))}
                  />
                  <span className="w-28 text-sm tabular text-muted-foreground">{formatCOP(Number(draft[c.codigo_plu] || 0))}</span>
                  <Button
                    size="sm"
                    disabled={saveM.isPending}
                    onClick={() => saveM.mutate({ plu: c.codigo_plu, precio: Number(draft[c.codigo_plu] ?? 0) })}
                  >
                    Guardar
                  </Button>
                </div>
              ))}
            </div>
          </Panel>
        )}
      </PageBody>
    </RoleLayout>
  );
}
