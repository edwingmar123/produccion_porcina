import { useEffect, useState } from "react";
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
import {
  clearDraft,
  enqueuePending,
  isOnline,
  loadDraft,
  saveDraft,
  upsertConductorLocal,
} from "@/lib/offline-db";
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
  const puede = role === "despachador" || role === "general";
  if (!puede || detail.pedido.status !== "por_despachar") return null;
  return <DespacharPanelInner detail={detail} />;
}

function DespacharPanelInner({ detail }: { detail: PedidoDetail }) {
  const { pedido, lineas } = detail;
  const sugerido = sugerirFormatoDespacho(pedido.ruta_nombre);
  const draftId = `despacho-form-${pedido.id}`;
  const [formato, setFormato] = useState<DespachoFormato>(sugerido);
  const [salida, setSalida] = useState<DespachoSalida>(() => emptySalida());
  const [recogida, setRecogida] = useState<DespachoRecogida>(() => {
    const e = emptyRecogida();
    e.ruta_destino = pedido.ruta_nombre ?? pedido.cliente_ciudad ?? "";
    const kg = lineas.reduce((s, l) => s + Number(l.cantidad_real ?? l.cantidad), 0);
    e.kg_despachados = String(Math.round(kg * 100) / 100);
    return e;
  });

  useEffect(() => {
    void loadDraft<{ formato: DespachoFormato; salida: DespachoSalida; recogida: DespachoRecogida }>(draftId).then(
      (d) => {
        if (!d) return;
        if (d.formato) setFormato(d.formato);
        if (d.salida) setSalida(d.salida);
        if (d.recogida) setRecogida(d.recogida);
      },
    );
  }, [draftId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void saveDraft(draftId, "despacho_form", { formato, salida, recogida });
    }, 400);
    return () => window.clearTimeout(t);
  }, [draftId, formato, salida, recogida]);

  const queryClient = useQueryClient();
  const key = pedidoQueryOptions(pedido.id).queryKey;

  const mutation = useMutation({
    mutationFn: async () => {
      const data = formato === "recogida" ? recogida : salida;
      const err = validarDespacho(formato, data);
      if (err) throw new Error(err);

      if (formato === "recogida") {
        await upsertConductorLocal({
          nombre: recogida.conductor_nombre,
          cedula: recogida.conductor_cedula,
          placa: recogida.placa,
        });
      } else {
        await upsertConductorLocal({
          nombre: salida.nombre_conductor,
          placa: salida.placa_vehiculo,
        });
      }

      if (!isOnline() && !isDemoMode()) {
        await enqueuePending("despachador_marcar_listo", {
          p_pedido: pedido.id,
          p_formato: formato,
          p_despacho: data,
        });
        return { offline: true as const };
      }

      if (isDemoMode()) {
        demoDespachadorMarcarListo(pedido.id, formato, data);
        return {};
      }
      const { error } = await supabase.rpc("despachador_marcar_listo", {
        p_pedido: pedido.id,
        p_formato: formato,
        p_despacho: data,
      });
      if (error) {
        if (!isOnline() || /Failed to fetch|NetworkError|fetch/i.test(error.message)) {
          await enqueuePending("despachador_marcar_listo", {
            p_pedido: pedido.id,
            p_formato: formato,
            p_despacho: data,
          });
          return { offline: true as const };
        }
        throw error;
      }
      return {};
    },
    onSuccess: async (r) => {
      await clearDraft(draftId);
      if (r && "offline" in r && r.offline) {
        toast.message("Sin internet: despacho guardado localmente; se enviará al reconectar.");
        return;
      }
      toast.success("Pedido despachado");
    },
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

function Field({ label, value }: { label: string; value?: string | number | null | undefined }) {
  const v = value == null || value === "" ? "—" : String(value);
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{v}</dd>
    </div>
  );
}

function asStr(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v);
  return s === "" ? null : s;
}

function triLabel(v: string | null) {
  if (v === "C") return "Cumple";
  if (v === "NC") return "No cumple";
  if (v === "NA") return "No aplica";
  return v;
}

/** Solo lectura cuando ya despachó. */
export function DespachoRegistradoPanel({ detail }: { detail: PedidoDetail }) {
  const { pedido } = detail;
  if (!pedido.despacho) return null;
  const d = pedido.despacho as Record<string, unknown>;
  const formato = pedido.despacho_formato ?? "";
  const esRecogida = formato === "recogida";

  if (esRecogida) {
    const vc = (d["vehiculo_carga"] as Record<string, unknown> | undefined) ?? {};
    return (
      <Panel title="Despacho registrado">
        <p className="mb-3 text-xs text-muted-foreground">Guía de transporte · recogida en planta (CP-FR-012)</p>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Fecha" value={asStr(d["fecha_despacho"])} />
          <Field label="Nº guía" value={asStr(d["numero_guia"])} />
          <Field label="Placa" value={asStr(d["placa"])} />
          <Field label="Conductor" value={asStr(d["conductor_nombre"])} />
          <Field label="Cédula conductor" value={asStr(d["conductor_cedula"])} />
          <Field label="Temp. vehículo (°C)" value={asStr(vc["temperatura_c"])} />
          <Field label="Temp. producto (°C)" value={asStr(d["temp_producto"])} />
          <Field label="Kg despachados" value={asStr(d["kg_despachados"])} />
          <Field label="Canastillas" value={asStr(d["num_canastillas"])} />
          <Field label="Ruta destino" value={asStr(d["ruta_destino"])} />
          <Field label="Tipo vehículo" value={asStr(d["tipo_vehiculo"])} />
          <Field label="Conservación" value={asStr(d["tipo_conservacion"])} />
          <Field label="Líder despacho" value={asStr(d["lider_nombre"])} />
        </dl>
      </Panel>
    );
  }

  const veh = (d["vehiculo"] as Record<string, unknown> | undefined) ?? {};
  const docs = (d["documentos"] as Record<string, unknown> | undefined) ?? {};
  return (
    <Panel title="Despacho registrado">
      <p className="mb-3 text-xs text-muted-foreground">
        {formato === "cartago" ? "Salida Cartago (CP-FR-010)" : "Salida Valle / Risaralda (CP-FR-009)"}
      </p>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Fecha" value={asStr(d["fecha_despacho"])} />
        <Field label="Hora cargue" value={asStr(d["hora_cargue"])} />
        <Field label="Placa" value={asStr(d["placa_vehiculo"])} />
        <Field label="Conductor" value={asStr(d["nombre_conductor"])} />
        <Field label="Temp. vehículo (°C)" value={asStr(d["temp_vehiculo"])} />
        <Field label="Temp. refrigerado (°C)" value={asStr(d["temp_producto_refrigerado"])} />
        <Field label="Temp. congelado (°C)" value={asStr(d["temp_producto_congelado"])} />
      </dl>
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Vehículo</p>
        <dl className="grid gap-2 sm:grid-cols-3">
          {Object.entries(veh).map(([k, v]) => (
            <Field key={k} label={k.replace(/_/g, " ")} value={triLabel(asStr(v))} />
          ))}
        </dl>
      </div>
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Documentos</p>
        <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Facturas" value={asStr(docs["facturas"])} />
          <Field label="Guía transporte" value={asStr(docs["guia_transporte"])} />
          <Field label="Trazabilidad" value={asStr(docs["trazabilidad"])} />
          <Field
            label="Otro"
            value={asStr(docs["otro"]) === "SI" ? asStr(docs["otro_detalle"]) || "Sí" : asStr(docs["otro"])}
          />
        </dl>
      </div>
    </Panel>
  );
}
