import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton } from "@/components/common/page";
import { PedidosTable } from "@/components/common/pedidos-table";
import { QueueTabs } from "@/components/common/queue-tabs";
import { DiaDisponibilidadPanel } from "@/components/ops/dia-disponibilidad-panel";
import type { PedidoStatus } from "@/lib/pedidos";
import { pedidosQueryOptions, requireRole } from "@/lib/queries";

/** Tras desposte (o legacy pago marcado / QR): Contable verifica. */
const POR_VERIFICAR_PAGO: PedidoStatus[] = ["stock_verificado", "pago_marcado", "pago_solicitado", "comprobante_recibido"];
/** Pago verificado: Despachador puede marcar listo. */
const PAGADOS: PedidoStatus[] = ["liberado_produccion", "por_despachar"];
const PROCESADOS: PedidoStatus[] = ["listo_despacho", "notificado_cliente", "archivado"];

export const Route = createFileRoute("/contable/")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["contable"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Contable · Porcicola Ops" }] }),
  component: ContablePage,
});

function ContablePage() {
  const { me } = Route.useRouteContext();
  const [tab, setTab] = useState("verificar");
  const all = [...POR_VERIFICAR_PAGO, ...PAGADOS, ...PROCESADOS] as PedidoStatus[];
  const q = useQuery(pedidosQueryOptions(all));

  const queues = useMemo(() => {
    const list = q.data ?? [];
    const filter = (statuses: PedidoStatus[]) => list.filter((p) => statuses.includes(p.status));
    return [
      {
        value: "verificar",
        label: "Por verificar pago",
        count: filter(POR_VERIFICAR_PAGO).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Desposte listo (o cobro legacy).</p>
            <p>
              Abre el pedido y pulsa <strong>Pago verificado</strong>. Luego el despachador marca listo para despacho.
            </p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(POR_VERIFICAR_PAGO)}
            timer="produccion"
            emptyTitle="Nada por verificar"
            emptyDescription="Cuando el despostador pulse «Hecho», aparecerán aquí."
          />
        ),
      },
      {
        value: "pagados",
        label: "Pago verificado",
        count: filter(PAGADOS).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Ya verificaste el pago.</p>
            <p>El despachador verifica empaque y luego despacha a transportadores.</p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(PAGADOS)}
            timer="produccion"
            emptyTitle="Ningún pago verificado aún"
          />
        ),
      },
      {
        value: "procesados",
        label: "Terminados",
        count: filter(PROCESADOS).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Trabajo terminado.</p>
            <p>Ya despachados. Solo consulta.</p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(PROCESADOS)}
            timer="duracion"
            emptyTitle="Aún no hay trabajos terminados"
          />
        ),
      },
    ];
  }, [q.data]);

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Contable"
        description="Verificas el pago tras el desposte («Pago verificado»). Las notificaciones avisan cuando hay stock listo."
      />
      <PageBody>
        {q.isLoading ? (
          <PageSkeleton />
        ) : (
          <div className="space-y-6">
            <QueueTabs queues={queues} value={tab} onChange={setTab} />
            <DiaDisponibilidadPanel collapsible />
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}
