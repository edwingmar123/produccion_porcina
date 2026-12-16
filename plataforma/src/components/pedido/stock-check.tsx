import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, PackageX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { demoVerificarStock } from "@/lib/demo-store";
import {
  errorMessage,
  formatCantidad,
  formatCOP,
  formatQtyInput,
  type AppRole,
  type PedidoLinea,
} from "@/lib/pedidos";
import { pedidoQueryOptions, type PedidoDetail } from "@/lib/queries";
import { sugerenciasCantidadDisponible } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { TrazabilidadChips } from "@/components/pedido/trazabilidad";

type RowState = {
  linea_id: string;
  cantidad_disponible: string;
};

function defaultRow(linea: PedidoLinea): RowState {
  return {
    linea_id: linea.id,
    // Por unidad el comercial pide piezas; aquí se ingresa el peso real en kg
    cantidad_disponible: linea.unidad === "UND" ? "" : formatQtyInput(linea.cantidad, linea.unidad),
  };
}

function syncRows(prev: RowState[], lineas: PedidoLinea[]): RowState[] {
  return lineas.map((l) => {
    const existing = prev.find((r) => r.linea_id === l.id);
    if (!existing) return defaultRow(l);
    return existing;
  });
}

function rowFor(rows: RowState[], linea: PedidoLinea): RowState {
  return rows.find((r) => r.linea_id === linea.id) ?? defaultRow(linea);
}

function setQty(prev: RowState[], lineaId: string, qty: string): RowState[] {
  return prev.map((r) => (r.linea_id === lineaId ? { ...r, cantidad_disponible: qty } : r));
}

function appendDigit(current: string, digit: string, allowDecimal: boolean): string {
  if (digit === ".") {
    if (!allowDecimal || current.includes(".")) return current;
    return current === "" ? "0." : `${current}.`;
  }
  if (current === "0" && digit !== ".") return digit;
  if (current.replace(".", "").length >= 6) return current;
  return `${current}${digit}`;
}

function backspaceQty(current: string): string {
  if (current.length <= 1) return "";
  return current.slice(0, -1);
}

function CantidadRealPicker({
  lineaId,
  pedida,
  unidad,
  precioUnitario,
  value,
  onChange,
}: {
  lineaId: string;
  pedida: number;
  unidad: "KG" | "UND";
  precioUnitario: number;
  value: string;
  onChange: (next: string) => void;
}) {
  // Por unidad se pesa en kg; el precio es siempre $/kg
  const unidadPeso: "KG" | "UND" = unidad === "UND" ? "KG" : unidad;
  const presets = useMemo(
    () => (unidad === "UND" ? [] : sugerenciasCantidadDisponible(pedida, unidad)),
    [pedida, unidad],
  );
  const selected = Number(value);
  const qty = Number(value);
  const subtotal = Number.isFinite(qty) && qty > 0 ? Math.round(qty * precioUnitario) : null;
  const pad = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"];

  return (
    <div className="mt-3 space-y-3 rounded-md border bg-background p-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {unidad === "UND" ? "Peso real (kg)" : "Cantidad real pesada"}
          </p>
          <p className="text-3xl font-semibold tabular-nums leading-none">
            {value === "" ? "—" : value}
            <span className="ml-1 text-base font-medium text-muted-foreground">{unidadPeso === "KG" ? "kg" : "und"}</span>
          </p>
          <p className="mt-2 text-base font-semibold text-foreground">
            Pedido: <span className="text-xl tabular-nums">{formatCantidad(pedida, unidad)}</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {unidad === "UND"
              ? `Ingresa el peso de la balanza · ${formatCOP(precioUnitario)}/kg`
              : `Puedes pesar un poco más o un poco menos · ${formatCOP(precioUnitario)}/kg`}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Valor de esta línea</p>
          <p className="text-2xl font-semibold tabular-nums leading-none">{subtotal != null ? formatCOP(subtotal) : "—"}</p>
        </div>
      </div>

      {presets.length > 0 ? (
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Elige rápido</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {presets.map((n) => {
              const active = Number.isFinite(selected) && Math.abs(selected - n) < 0.0001;
              return (
                <Button
                  key={n}
                  type="button"
                  size="lg"
                  className="h-12 text-base font-semibold"
                  variant={active ? "default" : "outline"}
                  onClick={() => onChange(formatQtyInput(n, unidadPeso))}
                >
                  {formatCantidad(n, unidadPeso)}
                </Button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">O escribe con el teclado</p>
        <div className="grid grid-cols-3 gap-2">
          {pad.map((key) => (
            <Button
              key={`${lineaId}-${key}`}
              type="button"
              size="lg"
              variant={key === "C" || key === "⌫" ? "secondary" : "outline"}
              className="h-14 text-xl font-semibold"
              onClick={() => {
                if (key === "C") onChange("");
                else if (key === "⌫") onChange(backspaceQty(value));
                else onChange(appendDigit(value, key, true));
              }}
            >
              {key}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StockCheckPanel({ detail, role }: { detail: PedidoDetail; role: AppRole | null }) {
  const { pedido, lineas } = detail;
  const canEdit =
    (role === "carnicero" || role === "general") && pedido.status === "verificado_comercial";
  const queryClient = useQueryClient();
  const key = pedidoQueryOptions(pedido.id).queryKey;

  const [rows, setRows] = useState<RowState[]>(() => lineas.map(defaultRow));
  const lineasKey = lineas.map((l) => `${l.id}:${l.cantidad}`).join("|");
  useEffect(() => {
    setRows((prev) => syncRows(prev, lineas));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineasKey]);

  const valorRealPagar = useMemo(() => {
    return lineas.reduce((sum, l) => {
      const row = rowFor(rows, l);
      const qty = Number(row.cantidad_disponible);
      if (!(Number.isFinite(qty) && qty > 0)) return sum;
      return sum + Math.round(qty * l.precio_unitario);
    }, 0);
  }, [lineas, rows]);
  const montoPedido = useMemo(
    () =>
      lineas.reduce((sum, l) => {
        if (l.unidad === "UND") return sum;
        return sum + Math.round(l.cantidad * l.precio_unitario);
      }, 0),
    [lineas],
  );

  const mutation = useMutation({
    mutationFn: async () => {
      for (const l of lineas) {
        const row = rowFor(rows, l);
        const qty = Number(row.cantidad_disponible);
        if (!(qty > 0)) throw new Error(`Indica la cantidad real pesada para ${l.nombre}`);
      }
      const ajustes = lineas.map((l) => {
        const row = rowFor(rows, l);
        return {
          linea_id: l.id,
          estado: "ok" as const,
          cantidad_disponible: Number(row.cantidad_disponible),
        };
      });
      if (isDemoMode()) {
        demoVerificarStock(pedido.id, ajustes, "");
      } else {
        const { error } = await supabase.rpc("verificar_stock", {
          p_pedido: pedido.id,
          p_ajustes: ajustes,
          p_novedades: "",
        });
        if (error) throw error;
      }
      return { ajustes };
    },
    onSuccess: async (result) => {
      queryClient.setQueryData(key, (prev: PedidoDetail | undefined) => {
        if (!prev) return prev;
        return {
          ...prev,
          pedido: { ...prev.pedido, status: "stock_verificado" as const },
          lineas: prev.lineas.map((l) => {
            const a = result.ajustes.find((x) => x.linea_id === l.id);
            if (!a) return l;
            return { ...l, cantidad_real: a.cantidad_disponible };
          }),
        };
      });
      await queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
      void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
      toast.success("Corte y empacado listos. Pedido enviado a Comercial para cobro.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!canEdit && pedido.status !== "stock_verificado" && !lineas.some((l) => l.cantidad_real != null)) {
    return null;
  }

  if (!canEdit) {
    if (!lineas.some((l) => l.cantidad_real != null)) return null;
    return (
      <div className="rounded-lg border border-status-verificado/30 bg-status-verificado/5 p-4">
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="size-4 text-status-verificado" />
          Desposte (pesos reales)
        </h3>
        <TrazabilidadChips pedido={pedido} className="mb-3 flex flex-wrap gap-2" />
        <ul className="space-y-1 text-sm">
          {lineas.map((l) => {
            const real = l.cantidad_real;
            const unidadReal = l.unidad === "UND" ? "KG" : l.unidad;
            const valor =
              real != null && real > 0 ? formatCOP(Math.round(real * l.precio_unitario)) : null;
            return (
              <li key={l.id} className="flex justify-between gap-2 border-b border-border/60 py-1 last:border-0">
                <span>
                  {l.nombre}{" "}
                  <span className="font-mono text-xs text-muted-foreground">
                    ({formatCantidad(l.cantidad, l.unidad)}
                    {real != null ? ` → ${formatCantidad(real, unidadReal)}` : ""})
                  </span>
                </span>
                <span className="text-right font-medium">
                  {real != null ? formatCantidad(real, unidadReal) : "—"}
                  {valor ? <span className="mt-0.5 block font-mono text-xs text-foreground">{valor}</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 flex justify-between border-t pt-2 text-sm font-semibold">
          <span>Valor real a cobrar</span>
          <span className="tabular">{formatCOP(pedido.monto_estimado)}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border-2 border-status-verificado/40 bg-card p-4 shadow-sm">
      <h3 className="mb-1 flex items-center gap-2 text-base font-semibold">
        <PackageX className="size-5 text-status-verificado" />
        Corte y empacado
      </h3>
      <p className="mb-3 text-sm text-muted-foreground">
        Ingresa el peso real de la balanza por cada producto. Puedes quedar un poco por encima o por debajo del
        nominal. Al confirmar, el inventario se ajusta con el peso real.
      </p>
      <TrazabilidadChips pedido={pedido} className="mb-3 flex flex-wrap gap-2" />

      <div className="mb-4 rounded-md border-2 border-violet-500/45 bg-violet-500/10 px-4 py-3 text-violet-950">
        <p className="text-sm font-semibold uppercase tracking-wide">Notas comerciales</p>
        <p className="mt-2 whitespace-pre-line text-lg font-medium leading-snug">
          {pedido.notas_comercial?.trim() ? pedido.notas_comercial.trim() : "Sin notas comerciales."}
        </p>
      </div>

      <div className="space-y-3">
        {lineas.map((l) => {
          const row = rowFor(rows, l);
          return (
            <div key={l.id} className="rounded-md border bg-muted/30 p-3">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="text-lg font-semibold">{l.nombre}</p>
                  <p className="text-base font-medium tabular-nums">
                    Pedido: {formatCantidad(l.cantidad, l.unidad)}
                    {l.unidad === "UND" ? " · pesar en kg" : ""}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {l.codigo_plu} · {formatCOP(l.precio_unitario)}/kg
                  </p>
                </div>
              </div>
              <CantidadRealPicker
                lineaId={l.id}
                pedida={l.cantidad}
                unidad={l.unidad}
                precioUnitario={l.precio_unitario}
                value={row.cantidad_disponible}
                onChange={(next) => setRows((prev) => setQty(prev, l.id, next))}
              />
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-md border border-primary/30 bg-primary/5 p-3">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Valor real a pagar</p>
        <p className="text-3xl font-semibold tabular-nums">{formatCOP(valorRealPagar)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Pedido original: {formatCOP(montoPedido)}
          {valorRealPagar !== montoPedido ? (
            <span className="ml-1 font-medium text-foreground">
              ({valorRealPagar > montoPedido ? "+" : ""}
              {formatCOP(valorRealPagar - montoPedido)})
            </span>
          ) : null}
        </p>
      </div>

      <div className="mt-4 flex justify-end">
        <Button variant="success" disabled={mutation.isPending} onClick={() => mutation.mutate()} className="h-10">
          <CheckCircle2 />
          Hecho — cortado y empacado
        </Button>
      </div>
    </div>
  );
}
