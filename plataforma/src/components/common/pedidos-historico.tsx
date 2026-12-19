import { useCallback, useEffect, useState } from "react";
import { PedidosTable, type TimerMode } from "@/components/common/pedidos-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchPedidosPage } from "@/lib/queries";
import { errorMessage, type Pedido, type PedidoStatus } from "@/lib/pedidos";
import { toast } from "sonner";

const PAGE = 20;

export function PedidosHistorico({
  statuses,
  timer = "duracion",
  emptyTitle = "Sin resultados",
  emptyDescription,
}: {
  statuses: PedidoStatus[];
  timer?: TimerMode;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [cliente, setCliente] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [applied, setApplied] = useState({ cliente: "", desde: "", hasta: "" });
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (opts: { reset: boolean; offset: number; filters: typeof applied }) => {
      if (opts.reset) setLoading(true);
      else setLoadingMore(true);
      try {
        const page = await fetchPedidosPage({
          statuses,
          ...(opts.filters.cliente ? { cliente: opts.filters.cliente } : {}),
          ...(opts.filters.desde ? { desde: opts.filters.desde } : {}),
          ...(opts.filters.hasta ? { hasta: opts.filters.hasta } : {}),
          limit: PAGE,
          offset: opts.offset,
        });
        setPedidos((prev) => (opts.reset ? page.pedidos : [...prev, ...page.pedidos]));
        setHasMore(page.hasMore);
        setOffset(opts.offset + page.pedidos.length);
      } catch (e) {
        toast.error(errorMessage(e));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [statuses],
  );

  useEffect(() => {
    void load({ reset: true, offset: 0, filters: applied });
  }, [applied, load]);

  function aplicarFiltros(e: React.FormEvent) {
    e.preventDefault();
    setApplied({ cliente: cliente.trim(), desde, hasta });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={aplicarFiltros} className="grid gap-3 rounded-md border bg-card p-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <Label htmlFor="h-cliente" className="text-xs">
            Cliente (nombre o cédula)
          </Label>
          <Input
            id="h-cliente"
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
            placeholder="Buscar…"
          />
        </div>
        <div>
          <Label htmlFor="h-desde" className="text-xs">
            Desde
          </Label>
          <Input id="h-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="h-hasta" className="text-xs">
            Hasta
          </Label>
          <Input id="h-hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <div className="flex items-end gap-2 sm:col-span-4">
          <Button type="submit" size="sm">
            Filtrar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setCliente("");
              setDesde("");
              setHasta("");
              setApplied({ cliente: "", desde: "", hasta: "" });
            }}
          >
            Limpiar
          </Button>
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <>
          <PedidosTable
            pedidos={pedidos}
            timer={timer}
            emptyTitle={emptyTitle}
            emptyDescription={emptyDescription}
          />
          {hasMore ? (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={loadingMore}
                onClick={() => void load({ reset: false, offset, filters: applied })}
              >
                {loadingMore ? "Cargando…" : "Cargar más"}
              </Button>
            </div>
          ) : pedidos.length > 0 ? (
            <p className="text-center text-xs text-muted-foreground">No hay más pedidos con estos filtros.</p>
          ) : null}
        </>
      )}
    </div>
  );
}
