import { useEffect, useMemo, useState } from "react";
import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton } from "@/components/common/page";
import { PedidosTable } from "@/components/common/pedidos-table";
import { PedidosHistorico } from "@/components/common/pedidos-historico";
import { QueueTabs } from "@/components/common/queue-tabs";
import { DiaDisponibilidadPanel } from "@/components/ops/dia-disponibilidad-panel";
import { CrearPedidoDemoButton, CrearPedidoManualButton } from "@/components/pedido/crear-pedido";
import type { PedidoStatus } from "@/lib/pedidos";
import { countPedidosByStatus, pedidosQueryOptions, requireRole } from "@/lib/queries";

/** Nuevos pedidos del bot / captura. */
const POR_VERIFICAR: PedidoStatus[] = ["capturado"];
/** Ya verificados por Comercial; esperan desposte. */
const VERIFICADOS: PedidoStatus[] = ["verificado_comercial"];
/** Despostador confirmó pesos: Contable / Despacho siguen. */
const EN_PROCESO: PedidoStatus[] = ["stock_verificado", "pago_marcado", "liberado_produccion", "por_despachar"];
/** Legacy cobro WhatsApp / QR. */
const EN_CIERRE: PedidoStatus[] = ["pago_solicitado", "comprobante_recibido"];
/** Terminados (paginado / filtrado bajo demanda). */
const HISTORICO: PedidoStatus[] = [
  "listo_despacho",
  "notificado_cliente",
  "archivado",
  "rechazado",
  "cancelado",
  "en_correccion",
];

const ACTIVOS = [...POR_VERIFICAR, ...VERIFICADOS, ...EN_PROCESO, ...EN_CIERRE] as PedidoStatus[];

export const Route = createFileRoute("/comercial")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["comercial"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Comercial · Porcicola Ops" }] }),
  component: ComercialShell,
});

function ComercialShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname !== "/comercial" && pathname !== "/comercial/") {
    return <Outlet />;
  }
  return <ComercialPage />;
}

function ComercialPage() {
  const { me } = Route.useRouteContext();
  const [tab, setTab] = useState("verificar");
  const q = useQuery(pedidosQueryOptions(ACTIVOS));
  const [histCount, setHistCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void countPedidosByStatus(HISTORICO).then((n) => {
      if (!cancelled) setHistCount(n);
    });
    return () => {
      cancelled = true;
    };
  }, [q.dataUpdatedAt]);

  const queues = useMemo(() => {
    const list = q.data ?? [];
    const filter = (statuses: PedidoStatus[]) => list.filter((p) => statuses.includes(p.status));
    return [
      {
        value: "verificar",
        label: "Por verificar",
        count: filter(POR_VERIFICAR).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Pedidos nuevos que aún no has revisado.</p>
            <p>
              Revisa cliente, productos y stock disponible. Si todo cuadra, márcalo como verificado: se reserva
              inventario y arranca el cronómetro.
            </p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(POR_VERIFICAR)}
            emptyTitle="No hay pedidos por verificar"
            emptyDescription="Crea un pedido demo o espera uno del bot de WhatsApp."
          />
        ),
      },
      {
        value: "verificados",
        label: "En desposte",
        count: filter(VERIFICADOS).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Ya los aprobaste; el cronómetro ya corre.</p>
            <p>Esperan que el despostador corte, empace y pulse «Hecho».</p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(VERIFICADOS)}
            emptyTitle="Nadie en desposte"
            emptyDescription="Cuando pulses «Pedido verificado», aparecerán aquí."
            timer="produccion"
          />
        ),
      },
      {
        value: "proceso",
        label: "En proceso",
        count: filter(EN_PROCESO).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Desposte listo.</p>
            <p>Contable verifica el pago y el despachador completa la salida. Solo consulta.</p>
          </>
        ),
        content: (
          <PedidosTable
            pedidos={filter(EN_PROCESO)}
            emptyTitle="Nada en proceso"
            emptyDescription="Cuando el despostador pulse «Hecho», aparecerán aquí."
            timer="produccion"
          />
        ),
      },
      {
        value: "cierre",
        label: "Cobro legacy",
        count: filter(EN_CIERRE).length,
        hint: (
          <>
            <p className="font-medium text-foreground">Pasos antiguos de cobro (WhatsApp / QR).</p>
            <p>Solo si quedó algún pedido en esa ruta.</p>
          </>
        ),
        content: <PedidosTable pedidos={filter(EN_CIERRE)} emptyTitle="Nada en cobro legacy" timer="cola" />,
      },
      {
        value: "historico",
        label: "Terminados",
        count: histCount ?? 0,
        hint: (
          <>
            <p className="font-medium text-foreground">Trabajo terminado.</p>
            <p>
              Se cargan de a 20 (los más recientes). Filtra por cliente o fechas; «Cargar más» trae de la base de
              datos.
            </p>
          </>
        ),
        content: (
          <PedidosHistorico
            statuses={HISTORICO}
            timer="duracion"
            emptyTitle="Sin terminados aún"
            emptyDescription="Cuando haya pedidos cerrados, aparecerán aquí."
          />
        ),
      },
    ];
  }, [q.data, histCount]);

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Comercial"
        description="Verifica pedidos y sigue el avance. Contable cobra/verifica; Despacho marca listo para salida."
        actions={
          <>
            <CrearPedidoDemoButton />
            <CrearPedidoManualButton />
          </>
        }
      />
      <PageBody>
        {q.isLoading ? (
          <PageSkeleton />
        ) : (
          <div className="space-y-6">
            <QueueTabs queues={queues} value={tab} onChange={setTab} />
            <DiaDisponibilidadPanel title="Disponible para vender" collapsible />
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}
