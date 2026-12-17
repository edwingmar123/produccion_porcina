import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton } from "@/components/common/page";
import { PedidosTable } from "@/components/common/pedidos-table";
import { QueueTabs } from "@/components/common/queue-tabs";
import type { PedidoStatus } from "@/lib/pedidos";
import { pedidosQueryOptions, requireRole } from "@/lib/queries";

/** Revisión de empaque/corte. */
const POR_VERIFICAR: PedidoStatus[] = ["stock_verificado", "liberado_produccion"];
/** Empaque OK: datos de salida y entrega a transportadores. */
const POR_DESPACHAR: PedidoStatus[] = ["por_despachar"];
/** Ya salió. Solo consulta. */
const DESPACHADO: PedidoStatus[] = ["listo_despacho", "notificado_cliente", "archivado"];

export const Route = createFileRoute("/despachador")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["despachador", "general"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Despacho · Porcicola Ops" }] }),
  component: DespachadorPage,
});

function DespachadorPage() {
  const { me } = Route.useRouteContext();
  const [tab, setTab] = useState("verificar");
  const all = [...POR_VERIFICAR, ...POR_DESPACHAR, ...DESPACHADO] as PedidoStatus[];
  const q = useQuery(pedidosQueryOptions(all));

  const queues = useMemo(() => {
    const list = q.data ?? [];
    const filter = (statuses: PedidoStatus[]) => list.filter((p) => statuses.includes(p.status));
    return [
      {
        value: "verificar",
        label: "Por verificar pedido",
        count: filter(POR_VERIFICAR).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Desposte listo: revisa empaque y corte.</p>
            <p>
              Abre el pedido y confirma que esté bien empacado. Luego pasa a <strong>Por despachar</strong>.
            </p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(POR_VERIFICAR)}
            timer="produccion"
            emptyTitle="Nada por verificar"
            emptyDescription="Cuando el despostador pulse «Hecho», aparecerán aquí."
          />
        ),
      },
      {
        value: "despachar",
        label: "Por despachar",
        count: filter(POR_DESPACHAR).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Empaque OK: entrega a transportadores.</p>
            <p>
              Abre el pedido, completa el formato de salida (placa, temperaturas, etc.) y pulsa{" "}
              <strong>Despachar</strong>.
            </p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(POR_DESPACHAR)}
            timer="produccion"
            emptyTitle="Nada por despachar"
            emptyDescription="Cuando confirmes el empaque, aparecerán aquí."
          />
        ),
      },
      {
        value: "despachado",
        label: "Despachado",
        count: filter(DESPACHADO).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Ya salieron con transportadores o recogida.</p>
            <p>Solo consulta. Sin acciones.</p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(DESPACHADO)}
            timer="duracion"
            emptyTitle="Aún no hay despachados"
            readOnlyHint="Cola de consulta (como Terminados en Comercial)."
          />
        ),
      },
    ];
  }, [q.data]);

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Despacho"
        description="Verifica empaque/corte, completa la salida y entrega a transportadores."
      />
      <PageBody>
        {q.isLoading ? (
          <PageSkeleton />
        ) : (
          <div className="space-y-6">
            <QueueTabs queues={queues} value={tab} onChange={setTab} />
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}
