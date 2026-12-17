import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import {
  DespachoFormatoPicker,
  DespachoRecogidaForm,
  DespachoSalidaForm,
} from "@/components/despacho/despacho-form";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import {
  emptyRecogida,
  emptySalida,
  sugerirFormatoDespacho,
  validarDespacho,
  type DespachoFormato,
  type DespachoRecogida,
  type DespachoSalida,
} from "@/lib/despacho";
import { demoDespachadorMarcarListo, demoDespachadorVerificarEmpaque } from "@/lib/demo-store";
import { errorMessage, formatCantidad, formatCOP, STATUS_LABEL, type PedidoStatus } from "@/lib/pedidos";
import { pedidoQueryOptions, pedidosQueryOptions, requireRole, type PedidoDetail } from "@/lib/queries";

type Tab = "verificar" | "despachar" | "despachado";

/** Revisión de empaque/corte. */
const POR_VERIFICAR: PedidoStatus[] = ["stock_verificado", "liberado_produccion"];
/** Empaque OK: cargar datos y entregar a transportadores. */
const POR_DESPACHAR: PedidoStatus[] = ["por_despachar"];
/** Ya salió con transportadores / recogida. Solo consulta. */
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
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("verificar");
  const [activeId, setActiveId] = useState<string | null>(null);
  const q = useQuery(pedidosQueryOptions([...POR_VERIFICAR, ...POR_DESPACHAR, ...DESPACHADO]));

  const porVerificar = useMemo(
    () => (q.data ?? []).filter((p) => POR_VERIFICAR.includes(p.status)),
    [q.data],
  );
  const porDespachar = useMemo(
    () => (q.data ?? []).filter((p) => POR_DESPACHAR.includes(p.status)),
    [q.data],
  );
  const despachados = useMemo(() => (q.data ?? []).filter((p) => DESPACHADO.includes(p.status)), [q.data]);

  const list = tab === "verificar" ? porVerificar : tab === "despachar" ? porDespachar : despachados;

  const detailQ = useQuery({
    ...pedidoQueryOptions(activeId ?? ""),
    enabled: Boolean(activeId),
  });

  function refresh(id?: string | null) {
    void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
    if (id) void queryClient.invalidateQueries({ queryKey: ["pedido", id] });
  }

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Despacho"
        description="1) Verifica empaque y corte. 2) Completa datos de salida y entrega a transportadores. 3) Consulta despachados."
      />
      <PageBody>
        {q.isLoading ? (
          <PageSkeleton />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
            <Panel title="Cola">
              <div className="mb-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={tab === "verificar" ? "default" : "outline"}
                  onClick={() => setTab("verificar")}
                >
                  Por verificar pedido ({porVerificar.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={tab === "despachar" ? "default" : "outline"}
                  onClick={() => setTab("despachar")}
                >
                  Por despachar ({porDespachar.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={tab === "despachado" ? "default" : "outline"}
                  onClick={() => setTab("despachado")}
                >
                  Despachado ({despachados.length})
                </Button>
              </div>
              {list.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay pedidos en esta cola.</p>
              ) : (
                <ul className="divide-y">
                  {list.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={`flex w-full flex-col gap-0.5 px-2 py-2.5 text-left text-sm hover:bg-muted/50 ${activeId === p.id ? "bg-muted/60" : ""}`}
                        onClick={() => setActiveId(p.id)}
                      >
                        <span className="font-semibold">{p.codigo}</span>
                        <span className="text-muted-foreground">{p.cliente_nombre}</span>
                        <span className="text-xs text-muted-foreground">
                          {STATUS_LABEL[p.status]}
                          {p.ruta_nombre ? ` · ${p.ruta_nombre}` : ""}
                          {p.cliente_ciudad ? ` · ${p.cliente_ciudad}` : ""}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <div>
              {!activeId ? (
                <Panel title="Detalle">
                  <p className="text-sm text-muted-foreground">Elige un pedido de la cola.</p>
                </Panel>
              ) : detailQ.isLoading ? (
                <PageSkeleton />
              ) : detailQ.data ? (
                <DespachoPedidoPanel
                  key={`${detailQ.data.pedido.id}-${detailQ.data.pedido.status}`}
                  detail={detailQ.data}
                  tab={tab}
                  canAct={me.role === "despachador" || me.role === "general"}
                  onVerified={() => {
                    refresh(activeId);
                    setTab("despachar");
                  }}
                  onDespachado={() => {
                    refresh(activeId);
                    setActiveId(null);
                    setTab("despachado");
                  }}
                />
              ) : (
                <Panel title="Detalle">
                  <p className="text-sm text-destructive">No se pudo cargar el pedido.</p>
                </Panel>
              )}
            </div>
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}

function DespachoPedidoPanel({
  detail,
  tab,
  canAct,
  onVerified,
  onDespachado,
}: {
  detail: PedidoDetail;
  tab: Tab;
  canAct: boolean;
  onVerified: () => void;
  onDespachado: () => void;
}) {
  const { pedido, lineas } = detail;
  const sugerido = sugerirFormatoDespacho(pedido.ruta_nombre);
  const [formato, setFormato] = useState<DespachoFormato>(sugerido);
  const [salida, setSalida] = useState<DespachoSalida>(() => emptySalida());
  const [recogida, setRecogida] = useState<DespachoRecogida>(() => {
    const e = emptyRecogida();
    e.ruta_destino = pedido.ruta_nombre ?? pedido.cliente_ciudad ?? "";
    const kg = lineas.reduce((s, l) => s + Number(l.cantidad_real ?? l.cantidad), 0);
    e.kg_despachados = String(Math.round(kg * 100) / 100);
    return e;
  });

  const verifyM = useMutation({
    mutationFn: async () => {
      if (isDemoMode()) {
        demoDespachadorVerificarEmpaque(pedido.id);
        return;
      }
      const { error } = await supabase.rpc("despachador_verificar_empaque", { p_pedido: pedido.id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Empaque verificado. Pasa a «Por despachar».");
      onVerified();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const despacharM = useMutation({
    mutationFn: async () => {
      const data = formato === "recogida" ? recogida : salida;
      const err = validarDespacho(formato, data);
      if (err) throw new Error(err);
      if (isDemoMode()) {
        demoDespachadorMarcarListo(pedido.id, formato, data);
        return;
      }
      const { error } = await supabase.rpc("despachador_marcar_listo", {
        p_pedido: pedido.id,
        p_formato: formato,
        p_despacho: data,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pedido despachado");
      onDespachado();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const totalKg = lineas.reduce((s, l) => s + Number(l.cantidad_real ?? l.cantidad), 0);
  const showVerify = canAct && tab === "verificar" && POR_VERIFICAR.includes(pedido.status);
  const showForm = canAct && tab === "despachar" && pedido.status === "por_despachar";
  const readOnlyDespachado = tab === "despachado";

  return (
    <div className="space-y-4">
      <Panel title={`${pedido.codigo} · ${pedido.cliente_nombre}`}>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Estado</dt>
            <dd className="font-medium">{STATUS_LABEL[pedido.status]}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Ruta / ciudad</dt>
            <dd className="font-medium">
              {pedido.ruta_nombre || "—"}
              {pedido.cliente_ciudad ? ` · ${pedido.cliente_ciudad}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Teléfono</dt>
            <dd>{pedido.cliente_telefono || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Valor</dt>
            <dd className="font-mono">{formatCOP(pedido.monto_estimado)}</dd>
          </div>
        </dl>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-1 pr-2">Producto</th>
                <th className="py-1 pr-2 text-right">Pedido</th>
                <th className="py-1 text-right">Real</th>
              </tr>
            </thead>
            <tbody>
              {lineas.map((l) => (
                <tr key={l.id} className="border-b">
                  <td className="py-1.5 pr-2 font-medium">{l.nombre}</td>
                  <td className="py-1.5 pr-2 text-right tabular">{formatCantidad(l.cantidad, l.unidad)}</td>
                  <td className="py-1.5 text-right tabular">
                    {l.cantidad_real != null
                      ? formatCantidad(l.cantidad_real, l.unidad === "UND" ? "KG" : l.unidad)
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted-foreground">
            Total kg (real/pedido): {formatCantidad(totalKg, "KG")}
          </p>
        </div>
        <p className="mt-2">
          <Link
            to="/pedidos/$id"
            params={{ id: pedido.id }}
            className="text-sm text-primary underline-offset-2 hover:underline"
          >
            Ver pedido completo
          </Link>
        </p>
      </Panel>

      {showVerify ? (
        <Panel title="Verificar empaque y corte">
          <p className="mb-4 text-sm text-muted-foreground">
            Revisa que el pedido esté bien empacado y cortado. Si todo cuadra, confírmalo para pasar a la entrega
            a transportadores.
          </p>
          <Button
            type="button"
            size="lg"
            className="h-12 w-full text-base font-semibold"
            disabled={verifyM.isPending}
            onClick={() => verifyM.mutate()}
          >
            {verifyM.isPending ? "Guardando…" : "Empaque OK · Por despachar"}
          </Button>
        </Panel>
      ) : null}

      {showForm ? (
        <Panel title="Datos de salida · Entregar a transportadores">
          <div className="mb-4">
            <DespachoFormatoPicker
              value={formato}
              onChange={(f) => {
                setFormato(f);
                if (f === "recogida") {
                  setRecogida((r) => ({
                    ...r,
                    ruta_destino: r.ruta_destino || pedido.ruta_nombre || pedido.cliente_ciudad || "",
                  }));
                }
              }}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Sugerido por la ruta del pedido: {sugerirFormatoDespacho(pedido.ruta_nombre)}
            </p>
          </div>
          {formato === "recogida" ? (
            <DespachoRecogidaForm value={recogida} onChange={setRecogida} />
          ) : (
            <DespachoSalidaForm
              value={salida}
              onChange={setSalida}
              showCiudadDestino={formato === "valle_risaralda"}
            />
          )}
          <Button
            type="button"
            size="lg"
            className="mt-5 h-12 w-full text-base font-semibold"
            disabled={despacharM.isPending}
            onClick={() => despacharM.mutate()}
          >
            {despacharM.isPending ? "Guardando…" : "Despachar"}
          </Button>
        </Panel>
      ) : null}

      {readOnlyDespachado ? (
        <Panel title="Despachado">
          <p className="mb-3 text-sm text-muted-foreground">Solo consulta. El pedido ya salió.</p>
          {pedido.despacho ? (
            <pre className="max-h-64 overflow-auto rounded-md bg-muted/40 p-3 text-xs">
              {JSON.stringify(pedido.despacho, null, 2)}
            </pre>
          ) : (
            <p className="text-sm text-muted-foreground">Sin detalle de salida guardado.</p>
          )}
        </Panel>
      ) : null}
    </div>
  );
}
