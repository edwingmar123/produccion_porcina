import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PackageCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/common/page";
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
import { errorMessage, type AppRole } from "@/lib/pedidos";
import { pedidoQueryOptions, type PedidoDetail } from "@/lib/queries";

/** Paso 1: confirmar empaque/corte → por_despachar. */
export function VerificarEmpaquePanel({ detail, role }: { detail: PedidoDetail; role: AppRole | null }) {
  const { pedido } = detail;
  const puede = role === "despachador" || role === "general";
  if (!puede || (pedido.status !== "stock_verificado" && pedido.status !== "liberado_produccion")) return null;

  const queryClient = useQueryClient();
  const key = pedidoQueryOptions(pedido.id).queryKey;

  const mutation = useMutation({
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
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
    },
  });

  return (
    <Panel className="border-status-verificado/50 bg-status-verificado/10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="label-caps text-status-verificado">Verificar pedido</p>
          <p className="mt-1 text-lg font-semibold">Revisa empaque y corte</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Confirma que el pedido esté bien empacado y cortado. Luego completarás los datos de salida.
          </p>
        </div>
        <Button
          variant="success"
          size="lg"
          className="h-14 shrink-0 px-8 text-base font-semibold"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
        >
          <PackageCheck className="size-5" />
          {mutation.isPending ? "Guardando…" : "Empaque OK"}
        </Button>
      </div>
    </Panel>
  );
}

/** Paso 2: formato de salida + entregar a transportadores → listo_despacho. */
export function DespacharPanel({ detail, role }: { detail: PedidoDetail; role: AppRole | null }) {
  const { pedido, lineas } = detail;
  const puede = role === "despachador" || role === "general";
  if (!puede || pedido.status !== "por_despachar") return null;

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

  const queryClient = useQueryClient();
  const key = pedidoQueryOptions(pedido.id).queryKey;

  const mutation = useMutation({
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
    onSuccess: () => toast.success("Pedido despachado"),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
    },
  });

  return (
    <Panel className="border-status-listo/40 bg-status-listo/10" title="Datos de salida · Despachar">
      <p className="mb-4 text-sm text-muted-foreground">
        Completa el formato según la ruta o recogida en planta. Luego entrega a transportadores.
      </p>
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
          Sugerido por la ruta: {sugerirFormatoDespacho(pedido.ruta_nombre)}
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
        variant="success"
        size="lg"
        className="mt-5 h-14 w-full text-base font-semibold sm:w-auto sm:px-10"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        <Truck className="size-5" />
        {mutation.isPending ? "Guardando…" : "Despachar"}
      </Button>
    </Panel>
  );
}

/** Solo lectura cuando ya despachó. */
export function DespachoRegistradoPanel({ detail }: { detail: PedidoDetail }) {
  const { pedido } = detail;
  if (pedido.status !== "listo_despacho" && !pedido.despacho) return null;
  if (!pedido.despacho) return null;
  return (
    <Panel title="Despacho registrado">
      <pre className="max-h-48 overflow-auto rounded-md bg-muted/40 p-3 text-xs">
        {JSON.stringify(
          { formato: pedido.despacho_formato, ...(pedido.despacho as object) },
          null,
          2,
        )}
      </pre>
    </Panel>
  );
}
