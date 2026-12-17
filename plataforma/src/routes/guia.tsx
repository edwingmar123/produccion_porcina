import { createFileRoute } from "@tanstack/react-router";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, Panel } from "@/components/common/page";
import { requireRole } from "@/lib/queries";

export const Route = createFileRoute("/guia")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, [
      "general",
      "comercial",
      "contable",
      "carnicero",
      "despachador",
      "inventario",
    ]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Guía · Porcicola Ops" }] }),
  component: GuiaPage,
});

function GuiaPage() {
  const { me } = Route.useRouteContext();
  return (
    <RoleLayout me={me}>
      <PageHeader title="Guía rápida" description="Flujo operativo actual de un pedido." />
      <PageBody className="space-y-4">
        <Panel title="Camino feliz">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>
              <strong>Comercial</strong> revisa y pulsa <em>Pedido verificado</em>.
            </li>
            <li>
              <strong>Despostador</strong> corta, empaca, registra peso real y pulsa <em>Hecho</em>.
            </li>
            <li>
              <strong>Contable</strong> confirma el cobro con <em>Pago verificado</em>.
            </li>
            <li>
              <strong>Despachador</strong> en <em>Por verificar pedido</em> confirma empaque/corte →{" "}
              <em>Por despachar</em>: completa formato de salida y entrega a transportadores →{" "}
              <em>Despachado</em> (solo consulta).
            </li>
          </ol>
        </Panel>
        <Panel title="Formatos de despacho">
          <ul className="space-y-1 text-sm text-muted-foreground">
            <li>
              <strong>Valle 1 / Valle 2 / Risaralda</strong> → CP-FR-009
            </li>
            <li>
              <strong>Cartago</strong> → CP-FR-010
            </li>
            <li>
              <strong>Recogida en planta</strong> → CP-FR-012 (guía de transporte)
            </li>
          </ul>
        </Panel>
        <Panel title="Botones canónicos">
          <ul className="space-y-1 font-mono text-sm">
            <li>Pedido verificado</li>
            <li>Hecho (desposte)</li>
            <li>Pago verificado</li>
            <li>Empaque OK · Por despachar</li>
            <li>Despachar</li>
          </ul>
        </Panel>
      </PageBody>
    </RoleLayout>
  );
}
