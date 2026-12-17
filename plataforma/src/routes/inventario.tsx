import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import { DiaDisponibilidadPanel } from "@/components/ops/dia-disponibilidad-panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { errorMessage, formatCantidad } from "@/lib/pedidos";
import { demoRegistrarReal } from "@/lib/proyeccion-demo";
import { catalogoQueryOptions, diaDisponibilidadQueryOptions, requireRole } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/inventario")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, ["inventario", "general"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Inventario · Porcicola Ops" }] }),
  component: InventarioPage,
});

const LETRAS = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".split("");
const NUM_PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"] as const;

function appendDigit(current: string, digit: string): string {
  if (digit === ".") {
    if (current.includes(".")) return current;
    return current === "" ? "0." : `${current}.`;
  }
  if (current === "0" && digit !== ".") return digit;
  if (current.replace(".", "").length >= 8) return current;
  return `${current}${digit}`;
}

function backspaceQty(current: string): string {
  if (current.length <= 1) return "";
  return current.slice(0, -1);
}

function InventarioPage() {
  const { me } = Route.useRouteContext();
  const canEdit = me.role === "inventario";
  const queryClient = useQueryClient();
  const catQ = useQuery(catalogoQueryOptions);
  const diaQ = useQuery(diaDisponibilidadQueryOptions);
  const [letra, setLetra] = useState<string | null>(null);
  const [plu, setPlu] = useState("");
  const [kilos, setKilos] = useState("");

  const catalog = catQ.data ?? [];

  const filtrados = useMemo(() => {
    if (!letra) return catalog;
    const L = letra.toLocaleUpperCase("es-CO");
    return catalog.filter((c) => {
      const nombre = c.nombre.trim().toLocaleUpperCase("es-CO");
      return nombre.startsWith(L);
    });
  }, [catalog, letra]);

  const producto = catalog.find((c) => c.codigo_plu === plu) ?? null;
  const row = (diaQ.data ?? []).find((r) => r.codigo_plu === plu);

  const saveM = useMutation({
    mutationFn: async () => {
      if (!canEdit) throw new Error("El admin puede ver el inventario real pero no editarlo");
      const kg = Number(kilos);
      if (!plu) throw new Error("Elige un producto");
      if (!(kg > 0)) throw new Error("Los kilos deben ser mayores a 0");
      if (isDemoMode()) {
        demoRegistrarReal(plu, kg);
        return;
      }
      const { error } = await supabase.rpc("inventario_registrar_real", {
        p_codigo_plu: plu,
        p_kilos: kg,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Peso real guardado · columna Real actualizada");
      setKilos("");
      void queryClient.invalidateQueries({ queryKey: ["dia-disponibilidad"] });
      void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  function onLetra(next: string | null) {
    setLetra(next);
    // Si el producto elegido ya no está en el filtro, limpia la selección
    if (next && plu) {
      const L = next.toLocaleUpperCase("es-CO");
      const ok = catalog.some(
        (c) => c.codigo_plu === plu && c.nombre.trim().toLocaleUpperCase("es-CO").startsWith(L),
      );
      if (!ok) setPlu("");
    }
  }

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Inventario real"
        description={
          canEdit
            ? "Elige producto (filtra por letra), ingresa el peso con el teclado y guarda. Actualiza la columna Real."
            : "Vista de solo lectura. El registro de pesos lo hace el rol Inventario."
        }
      />
      <PageBody>
        {catQ.isLoading ? (
          <PageSkeleton />
        ) : (
          <div className="space-y-6">
            {canEdit ? (
              <Panel title="Registrar peso">
                <div className="space-y-5">
                  <div>
                    <Label className="mb-2 block">Filtrar productos por letra</Label>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={letra === null ? "default" : "outline"}
                        className="h-9 min-w-12 px-2 text-sm font-semibold"
                        onClick={() => onLetra(null)}
                      >
                        Todos
                      </Button>
                      {LETRAS.map((L) => (
                        <Button
                          key={L}
                          type="button"
                          size="sm"
                          variant={letra === L ? "default" : "outline"}
                          className="h-9 w-9 p-0 text-sm font-semibold"
                          onClick={() => onLetra(L)}
                        >
                          {L}
                        </Button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {letra
                        ? `${filtrados.length} producto(s) con “${letra}”`
                        : `${catalog.length} productos · toca una letra para acortar la lista`}
                    </p>
                  </div>

                  <div className="grid gap-5 lg:grid-cols-2">
                    <div className="space-y-3">
                      <div>
                        <Label className="mb-1.5 block">Producto</Label>
                        <Select
                          value={plu || undefined}
                          onValueChange={setPlu}
                          disabled={filtrados.length === 0}
                        >
                          <SelectTrigger className="h-11 text-base" aria-label="Producto">
                            <SelectValue
                              placeholder={
                                filtrados.length === 0
                                  ? `Sin productos con “${letra}”`
                                  : "Elegir producto"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent className="max-h-72">
                            {filtrados.map((c) => (
                              <SelectItem key={c.codigo_plu} value={c.codigo_plu} className="text-base">
                                {c.nombre}
                                <span className="ml-2 font-mono text-xs text-muted-foreground">{c.codigo_plu}</span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {producto ? (
                          <p className="mt-2 text-sm text-muted-foreground">
                            Seleccionado: <span className="font-medium text-foreground">{producto.nombre}</span>
                            {row ? (
                              <>
                                {" "}
                                · Real actual{" "}
                                <span className="font-semibold tabular-nums text-foreground">
                                  {formatCantidad(row.real_kg, row.unidad)}
                                </span>
                              </>
                            ) : null}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <Label className="mb-1.5 block">Peso a registrar (kg)</Label>
                        <p className="rounded-md border bg-muted/40 px-4 py-3 text-4xl font-semibold tabular-nums leading-none">
                          {kilos === "" ? "—" : kilos}
                          <span className="ml-2 text-lg font-medium text-muted-foreground">kg</span>
                        </p>
                      </div>

                      <Button
                        type="button"
                        size="lg"
                        className="h-12 w-full text-base font-semibold"
                        disabled={saveM.isPending || !plu || !(Number(kilos) > 0)}
                        onClick={() => saveM.mutate()}
                      >
                        {saveM.isPending ? "Guardando…" : "Guardar"}
                      </Button>
                    </div>

                    <div>
                      <Label className="mb-1.5 block">Teclado numérico</Label>
                      <div className="grid grid-cols-3 gap-2">
                        {NUM_PAD.map((key) => (
                          <Button
                            key={key}
                            type="button"
                            size="lg"
                            variant={key === "⌫" ? "secondary" : "outline"}
                            className={cn("h-14 text-2xl font-semibold", key === "." && "text-xl")}
                            onClick={() => {
                              if (key === "⌫") setKilos((v) => backspaceQty(v));
                              else setKilos((v) => appendDigit(v, key));
                            }}
                          >
                            {key}
                          </Button>
                        ))}
                        <Button
                          type="button"
                          size="lg"
                          variant="secondary"
                          className="col-span-3 h-12 text-base font-semibold"
                          onClick={() => setKilos("")}
                        >
                          Limpiar
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </Panel>
            ) : null}

            <DiaDisponibilidadPanel title="Inventario del día (tabla)" />
          </div>
        )}
      </PageBody>
    </RoleLayout>
  );
}
