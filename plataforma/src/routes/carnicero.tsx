import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { demoAsignarDespostador } from "@/lib/demo-store";
import { formatCantidad, errorMessage, type Pedido, type PedidoStatus } from "@/lib/pedidos";
import { formatOperario as formatOp } from "@/components/pedido/trazabilidad";
import {
  despostadoresActivosQueryOptions,
  pedidoQueryOptions,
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
  "por_despachar",
  "listo_despacho",
  "notificado_cliente",
  "archivado",
];

export const Route = createFileRoute("/carnicero")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["carnicero", "general"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Despostaje · Porcicola Ops" }] }),
  component: DespostajePage,
});

function DespostajePage() {
  const { me } = Route.useRouteContext();
  const [tab, setTab] = useState<"pendientes" | "hechos">("pendientes");
  const all = [...STOCK, ...HECHOS] as PedidoStatus[];
  const q = useQuery(pedidosQueryOptions(all));
  const despostadoresQ = useQuery(despostadoresActivosQueryOptions);
  const queryClient = useQueryClient();

  const pendientes = useMemo(
    () => (q.data ?? []).filter((p) => p.status === "verificado_comercial"),
    [q.data],
  );
  const hechos = useMemo(
    () => (q.data ?? []).filter((p) => HECHOS.includes(p.status)),
    [q.data],
  );

  const list = tab === "pendientes" ? pendientes : hechos;

  const details = useQueries({
    queries: list.map((p) => ({
      ...pedidoQueryOptions(p.id),
      staleTime: 30_000,
    })),
  });

  const assignM = useMutation({
    mutationFn: async ({ pedidoId, userId }: { pedidoId: string; userId: string }) => {
      if (isDemoMode()) {
        demoAsignarDespostador(pedidoId, userId);
        return;
      }
      const { error } = await supabase.rpc("asignar_despostador", {
        p_pedido: pedidoId,
        p_user: userId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Despostador asignado");
      void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
      void queryClient.invalidateQueries({ queryKey: ["pedido"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Despostaje"
        description="Todos ven los pedidos. Elige con el desplegable quién toma cada uno; luego abre el pedido y pesa."
      />
      <PageBody className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={tab === "pendientes" ? "default" : "outline"}
            onClick={() => setTab("pendientes")}
          >
            Por despostar ({pendientes.length})
          </Button>
          <Button size="sm" variant={tab === "hechos" ? "default" : "outline"} onClick={() => setTab("hechos")}>
            Ya hechos ({hechos.length})
          </Button>
        </div>

        {q.isLoading ? (
          <PageSkeleton />
        ) : list.length === 0 ? (
          <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
            {tab === "pendientes"
              ? "Cuando Comercial verifique un pedido, aparecerá aquí."
              : "Aún no hay pedidos despostados."}
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((p, i) => (
              <PedidoCard
                key={p.id}
                pedido={p}
                lineas={details[i]?.data?.lineas ?? []}
                despostadores={despostadoresQ.data ?? []}
                pending={assignM.isPending}
                onAssign={(userId) => assignM.mutate({ pedidoId: p.id, userId })}
                showAssign={tab === "pendientes"}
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
  onAssign,
  pending,
  showAssign,
}: {
  pedido: Pedido;
  lineas: { nombre: string; cantidad: number; unidad: "KG" | "UND" }[];
  despostadores: { id: string; full_name: string; codigo_operario: string | null }[];
  onAssign: (userId: string) => void;
  pending: boolean;
  showAssign: boolean;
}) {
  const com = formatOp(pedido.comercial_nombre, pedido.comercial_codigo);
  const des = formatOp(pedido.despostador_nombre, pedido.despostador_codigo);

  return (
    <div className="flex flex-col rounded-lg border-2 bg-card p-4 shadow-sm">
      <div className="mb-2 flex items-start justify-between gap-2">
        <Link
          to="/pedidos/$id"
          params={{ id: pedido.id }}
          className="text-lg font-bold tracking-tight text-foreground hover:underline"
        >
          Pedido {pedido.codigo}
        </Link>
      </div>

      {com ? <p className="mb-1 text-xs text-muted-foreground">Comercial: {com}</p> : null}
      {des ? (
        <p className="mb-2 rounded-md bg-status-verificado/15 px-2 py-1 text-sm font-semibold text-status-verificado">
          Despostador: {des}
        </p>
      ) : showAssign ? (
        <p className="mb-2 text-xs text-amber-800">Sin despostador — elige uno abajo</p>
      ) : null}

      <ul className="mb-3 flex-1 space-y-1.5">
        {lineas.length === 0 ? (
          <li className="text-sm text-muted-foreground">Cargando productos…</li>
        ) : (
          lineas.map((l, idx) => (
            <li key={idx} className="text-base font-medium">
              {l.nombre}{" "}
              <span className="tabular-nums text-foreground">{formatCantidad(l.cantidad, l.unidad)}</span>
            </li>
          ))
        )}
      </ul>

      <div className="mb-3 rounded-md border border-violet-500/30 bg-violet-500/10 px-2.5 py-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-900">Notas comerciales</p>
        <p className="mt-1 whitespace-pre-line text-base font-medium leading-snug text-violet-950">
          {pedido.notas_comercial?.trim() || "—"}
        </p>
      </div>

      {showAssign ? (
        <label className="mb-2 block text-xs font-medium text-muted-foreground">
          Asignar despostador
          <select
            className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
            disabled={pending}
            value={pedido.despostador_id ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              if (v) onAssign(v);
            }}
          >
            <option value="">Seleccionar…</option>
            {despostadores.map((d) => (
              <option key={d.id} value={d.id}>
                {formatOp(d.full_name, d.codigo_operario) || d.full_name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <Button asChild variant="outline" size="sm" className="mt-auto w-full">
        <Link to="/pedidos/$id" params={{ id: pedido.id }}>
          Abrir pedido
        </Link>
      </Button>
    </div>
  );
}
