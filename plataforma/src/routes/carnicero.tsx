import { useMemo } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton } from "@/components/common/page";
import { formatOperario } from "@/components/pedido/trazabilidad";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage, formatCantidad, type Pedido, type PedidoStatus } from "@/lib/pedidos";
import {
  despostadoresQueryOptions,
  lineasPorPedidosQueryOptions,
  pedidosQueryOptions,
  requireRole,
} from "@/lib/queries";

const STOCK: PedidoStatus[] = ["verificado_comercial"];
const HECHOS: PedidoStatus[] = [
  "stock_verificado",
  "pago_marcado",
  "pago_solicitado",
  "comprobante_recibido",
  "liberado_produccion",
  "listo_despacho",
  "notificado_cliente",
  "archivado",
];

export const Route = createFileRoute("/carnicero")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["carnicero"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Despostaje · Porcicola Ops" }] }),
  component: DespostajePage,
});

function DespostajePage() {
  const { me } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const all = [...STOCK, ...HECHOS] as PedidoStatus[];
  const q = useQuery(pedidosQueryOptions(all));
  const pendientes = useMemo(
    () => (q.data ?? []).filter((p) => p.status === "verificado_comercial"),
    [q.data],
  );
  const ids = pendientes.map((p) => p.id);
  const lineasQ = useQuery(lineasPorPedidosQueryOptions(ids));
  const despQ = useQuery(despostadoresQueryOptions);

  const lineasByPedido = useMemo(() => {
    const map = new Map<string, NonNullable<typeof lineasQ.data>>();
    for (const l of lineasQ.data ?? []) {
      const arr = map.get(l.pedido_id) ?? [];
      arr.push(l);
      map.set(l.pedido_id, arr);
    }
    return map;
  }, [lineasQ.data]);

  const assignM = useMutation({
    mutationFn: async ({ pedidoId, userId }: { pedidoId: string; userId: string }) => {
      const { error } = await supabase.rpc("asignar_despostador", { p_pedido: pedidoId, p_user: userId });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pedido tomado");
      void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Despostaje"
        description="Tarjetas de pedidos para cortar. Elige un pedido con tu nombre y código; luego abre y registra el peso real."
      />
      <PageBody>
        {q.isLoading ? (
          <PageSkeleton />
        ) : pendientes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay pedidos pendientes de desposte.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pendientes.map((p) => (
              <PedidoCard
                key={p.id}
                pedido={p}
                lineas={lineasByPedido.get(p.id) ?? []}
                despostadores={despQ.data ?? []}
                assigning={assignM.isPending}
                onAssign={(userId) => assignM.mutate({ pedidoId: p.id, userId })}
                onOpen={() => navigate({ to: "/pedidos/$id", params: { id: p.id } })}
              />
            ))}
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}

function PedidoCard({
  pedido,
  lineas,
  despostadores,
  assigning,
  onAssign,
  onOpen,
}: {
  pedido: Pedido;
  lineas: { nombre: string; cantidad: number; unidad: "KG" | "UND" }[];
  despostadores: { id: string; full_name: string; codigo_operario: string | null }[];
  assigning: boolean;
  onAssign: (userId: string) => void;
  onOpen: () => void;
}) {
  const taken = formatOperario(pedido.despostador_nombre, pedido.despostador_codigo);
  const comercial = formatOperario(pedido.comercial_nombre, pedido.comercial_codigo);
  return (
    <article className="flex flex-col rounded-lg border-2 bg-card p-4 shadow-card">
      <button type="button" className="text-left" onClick={onOpen}>
        <h2 className="font-mono text-lg font-semibold tracking-tight">{pedido.codigo}</h2>
        {comercial ? <p className="mt-0.5 text-xs text-muted-foreground">Comercial {comercial}</p> : null}
        <ul className="mt-3 space-y-1">
          {lineas.length === 0 ? (
            <li className="text-sm text-muted-foreground">Cargando cortes…</li>
          ) : (
            lineas.map((l, i) => (
              <li key={i} className="flex justify-between gap-2 text-sm">
                <span className="font-medium">{l.nombre}</span>
                <span className="tabular">{formatCantidad(l.cantidad, l.unidad)}</span>
              </li>
            ))
          )}
        </ul>
        {pedido.notas_comercial?.trim() ? (
          <p className="mt-3 whitespace-pre-line rounded-md bg-violet-500/10 p-2 text-base leading-snug text-violet-950">
            {pedido.notas_comercial.trim()}
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Sin notas comerciales.</p>
        )}
      </button>
      <div className="mt-auto pt-3">
        {taken ? (
          <p className="text-sm font-medium">
            Tomado por {taken}
          </p>
        ) : (
          <label className="block text-xs text-muted-foreground">
            Tomar pedido
            <select
              className="mt-1 flex h-10 w-full rounded-md border bg-background px-2 text-sm"
              defaultValue=""
              disabled={assigning}
              onChange={(e) => {
                if (e.target.value) onAssign(e.target.value);
              }}
            >
              <option value="">Despostador…</option>
              {despostadores.map((d) => (
                <option key={d.id} value={d.id}>
                  {formatOperario(d.full_name, d.codigo_operario) ?? d.full_name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </article>
  );
}
