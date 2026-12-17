import { useQuery } from "@tanstack/react-query";
import { Panel } from "@/components/common/page";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { formatCantidad } from "@/lib/pedidos";
import { diaDisponibilidadQueryOptions, type DiaDisponibilidadRow } from "@/lib/queries";
import { cn } from "@/lib/utils";

function formatUltima(iso: string | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function DisponibilidadBody({
  rows,
  updated,
  proyFecha,
  opsFecha,
  totals,
  desfaseTotal,
  avanceTotal,
}: {
  rows: DiaDisponibilidadRow[];
  updated: string | undefined;
  proyFecha: string | undefined;
  opsFecha: string | undefined;
  totals: { proyectado: number; vendido: number; disponible: number; real: number };
  desfaseTotal: number;
  avanceTotal: number;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No hay proyección. El admin debe crearla.</p>;
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 text-xs text-muted-foreground">
        <div>
          <p>
            Día ops: <span className="font-medium text-foreground">{opsFecha}</span>
            {proyFecha && proyFecha !== opsFecha ? (
              <>
                {" "}
                · proyección activa: <span className="font-medium text-foreground">{proyFecha}</span>
              </>
            ) : null}
          </p>
          <p>Última actualización proyección: {formatUltima(updated)}</p>
        </div>
        <div className="text-right">
          <p>
            Total proyectado {formatCantidad(totals.proyectado, "KG")} · vendido {formatCantidad(totals.vendido, "KG")} ·
            disponible {formatCantidad(totals.disponible, "KG")}
          </p>
          <p>
            Real/Existen {formatCantidad(totals.real, "KG")} (inventario − vendido) · desfase{" "}
            <span className={cn(desfaseTotal > 0.0001 ? "text-amber-700" : desfaseTotal < -0.0001 ? "text-emerald-700" : "")}>
              {formatCantidad(Math.abs(desfaseTotal), "KG")}
              {desfaseTotal > 0.0001 ? " por debajo" : desfaseTotal < -0.0001 ? " por encima" : ""}
            </span>
          </p>
        </div>
      </div>
      <div className="mb-4">
        <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
          <span>Avance real vs proyección</span>
          <span className="tabular">{avanceTotal.toFixed(1)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(avanceTotal, 100)}%` }} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-2">Ref</th>
              <th className="py-2 pr-2">Producto</th>
              <th className="py-2 pr-2 text-right">Proyectado</th>
              <th className="py-2 pr-2 text-right">Vendido</th>
              <th className="py-2 pr-2 text-right">Disponible</th>
              <th className="py-2 pr-2 text-right">Real</th>
              <th className="py-2 pr-2 text-right">Desfase</th>
              <th className="py-2 text-right">Avance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.codigo_plu} className="border-b">
                <td className="py-1.5 pr-2 font-mono text-xs text-muted-foreground">{r.codigo_plu}</td>
                <td className="py-1.5 pr-2 font-medium">{r.nombre}</td>
                <td className="py-1.5 pr-2 text-right tabular">{formatCantidad(r.proyectado, r.unidad)}</td>
                <td className="py-1.5 pr-2 text-right tabular">{formatCantidad(r.vendido, r.unidad)}</td>
                <td className="py-1.5 pr-2 text-right tabular font-semibold">{formatCantidad(r.disponible, r.unidad)}</td>
                <td className="py-1.5 pr-2 text-right tabular">{formatCantidad(r.real_kg, r.unidad)}</td>
                <td
                  className={cn(
                    "py-1.5 pr-2 text-right tabular",
                    r.desfase > 0.0001 && "text-amber-700",
                    r.desfase < -0.0001 && "text-emerald-700",
                  )}
                >
                  {formatCantidad(Math.abs(r.desfase), r.unidad)}
                  {r.desfase > 0.0001 ? " ↓" : r.desfase < -0.0001 ? " ↑" : ""}
                </td>
                <td className="py-1.5 text-right tabular text-xs text-muted-foreground">{Number(r.avance_pct).toFixed(0)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function DiaDisponibilidadPanel({
  title = "Disponibilidad del día",
  collapsible = false,
}: {
  title?: string;
  /** Compacto / cerrado por defecto (Comercial y Contable). */
  collapsible?: boolean;
}) {
  const q = useQuery(diaDisponibilidadQueryOptions);
  const rows = q.data ?? [];
  const updated = rows[0]?.proyeccion_updated_at;
  const proyFecha = rows[0]?.fecha_proyeccion;
  const opsFecha = rows[0]?.fecha_ops;

  const totals = rows.reduce(
    (acc, r) => {
      acc.proyectado += Number(r.proyectado);
      acc.vendido += Number(r.vendido);
      acc.disponible += Number(r.disponible);
      acc.real += Number(r.real_kg);
      return acc;
    },
    { proyectado: 0, vendido: 0, disponible: 0, real: 0 },
  );
  const desfaseTotal = totals.proyectado - totals.real;
  const avanceTotal = totals.proyectado > 0 ? Math.min((totals.real / totals.proyectado) * 100, 999) : 0;

  const body = (
    <DisponibilidadBody
      rows={rows}
      updated={updated}
      proyFecha={proyFecha}
      opsFecha={opsFecha}
      totals={totals}
      desfaseTotal={desfaseTotal}
      avanceTotal={avanceTotal}
    />
  );

  if (!collapsible) {
    return <Panel title={title}>{body}</Panel>;
  }

  const summary =
    rows.length === 0
      ? "Sin proyección"
      : `Disp. ${formatCantidad(totals.disponible, "KG")} · vendido ${formatCantidad(totals.vendido, "KG")} · real ${formatCantidad(totals.real, "KG")}`;

  return (
    <Accordion type="single" collapsible className="rounded-md border bg-card shadow-card">
      <AccordionItem value="disponibilidad" className="border-0">
        <AccordionTrigger className="px-4 py-2.5 hover:no-underline">
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
            <span className="label-caps shrink-0">{title}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{summary}</span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="border-t px-4 pt-3">{body}</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
