import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage, formatCantidad, formatCOP } from "@/lib/pedidos";
import { catalogoQueryOptions, requireRole } from "@/lib/queries";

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
  const queryClient = useQueryClient();
  const q = useQuery(catalogoQueryOptions);
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!q.data) return;
    setDraft((prev) => {
      const next = { ...prev };
      for (const c of q.data) {
        if (next[c.codigo_plu] == null) next[c.codigo_plu] = String(c.stock);
      }
      return next;
    });
  }, [q.data]);

  const saveM = useMutation({
    mutationFn: async ({ plu, stock }: { plu: string; stock: number }) => {
      const { error } = await supabase.rpc("inventario_set_stock", { p_plu: plu, p_stock: stock });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Stock actualizado");
      void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Inventario"
        description="Cantidad disponible de cada corte. No puedes cambiar precios (eso es Contable)."
      />
      <PageBody>
        {q.isLoading ? (
          <PageSkeleton />
        ) : (
          <Panel title="Cortes">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-2">Corte</th>
                    <th className="py-2 pr-2">Unidad</th>
                    <th className="py-2 pr-2">Precio (solo lectura)</th>
                    <th className="py-2 pr-2">Reservado</th>
                    <th className="py-2 pr-2">Disponible</th>
                    <th className="py-2 pr-2">Stock físico</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {(q.data ?? []).map((c) => (
                    <tr key={c.codigo_plu} className="border-b">
                      <td className="py-2 pr-2 font-medium">{c.nombre}</td>
                      <td className="py-2 pr-2">{c.unidad}</td>
                      <td className="py-2 pr-2 tabular">{formatCOP(c.precio)}</td>
                      <td className="py-2 pr-2 tabular">{formatCantidad(c.reserved, c.unidad)}</td>
                      <td className="py-2 pr-2 tabular font-semibold">{formatCantidad(c.disponible, c.unidad)}</td>
                      <td className="py-2 pr-2">
                        <Input
                          className="h-9 w-28"
                          type="number"
                          min="0"
                          step={c.unidad === "KG" ? "0.1" : "1"}
                          value={draft[c.codigo_plu] ?? ""}
                          onChange={(e) => setDraft((d) => ({ ...d, [c.codigo_plu]: e.target.value }))}
                        />
                      </td>
                      <td className="py-2">
                        <Button
                          size="sm"
                          disabled={saveM.isPending}
                          onClick={() => saveM.mutate({ plu: c.codigo_plu, stock: Number(draft[c.codigo_plu] ?? 0) })}
                        >
                          Guardar
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </PageBody>
    </RoleLayout>
  );
}
