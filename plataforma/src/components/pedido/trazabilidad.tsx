import type { Pedido } from "@/lib/pedidos";

export function formatOperario(nombre?: string | null, codigo?: string | null) {
  const n = nombre?.trim();
  const c = codigo?.trim();
  if (!n && !c) return null;
  if (n && c) return `${n} · ${c}`;
  return n || c || null;
}

export function TrazabilidadChips({ pedido, className }: { pedido: Pedido; className?: string }) {
  const com = formatOperario(pedido.comercial_nombre, pedido.comercial_codigo);
  const des = formatOperario(pedido.despostador_nombre, pedido.despostador_codigo);
  if (!com && !des) return null;
  return (
    <div className={className ?? "flex flex-wrap gap-2"}>
      {com ? (
        <span className="rounded-full border bg-muted/60 px-2.5 py-0.5 text-xs">
          Comercial: <span className="font-medium">{com}</span>
        </span>
      ) : null}
      {des ? (
        <span className="rounded-full border border-status-verificado/40 bg-status-verificado/10 px-2.5 py-0.5 text-xs">
          Despostador: <span className="font-medium">{des}</span>
        </span>
      ) : (
        <span className="rounded-full border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground">
          Sin despostador
        </span>
      )}
    </div>
  );
}
