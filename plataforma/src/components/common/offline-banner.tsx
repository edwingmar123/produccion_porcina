import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { isOnline, listPending, removePending, type OfflinePendingOp } from "@/lib/offline-db";

async function flushPending(ops: OfflinePendingOp[]) {
  for (const op of ops) {
    try {
      if (op.kind === "crear_pedido") {
        const p = op.payload as Record<string, unknown>;
        const { error } = await supabase.rpc("crear_pedido", p as never);
        if (error) throw error;
      } else if (op.kind === "despachador_marcar_listo") {
        const p = op.payload as { p_pedido: string; p_formato: string; p_despacho: unknown };
        const { error } = await supabase.rpc("despachador_marcar_listo", {
          p_pedido: p.p_pedido,
          p_formato: p.p_formato,
          p_despacho: p.p_despacho as never,
        });
        if (error) throw error;
      } else if (op.kind === "despachador_verificar_empaque") {
        const p = op.payload as { p_pedido: string };
        const { error } = await supabase.rpc("despachador_verificar_empaque", { p_pedido: p.p_pedido });
        if (error) throw error;
      } else {
        continue;
      }
      await removePending(op.id);
    } catch {
      // deja en cola para el próximo intento
    }
  }
}

/** Aviso offline + sync de cola IndexedDB al volver internet. */
export function OfflineBanner() {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const queryClient = useQueryClient();

  useEffect(() => {
    const sync = () => setOnline(isOnline());
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function tick() {
      try {
        const ops = await listPending();
        if (!cancelled) setPending(ops.length);
        if (isOnline() && !isDemoMode() && ops.length > 0) {
          await flushPending(ops);
          const left = await listPending();
          if (!cancelled) setPending(left.length);
          if (left.length < ops.length) {
            toast.success("Se sincronizaron operaciones pendientes");
            void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
          }
        }
      } catch {
        /* ignore */
      }
    }
    void tick();
    const id = window.setInterval(() => void tick(), 15_000);
    const onOnline = () => void tick();
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.removeEventListener("online", onOnline);
    };
  }, [queryClient]);

  if (online && pending === 0) return null;

  return (
    <div
      className={
        online
          ? "border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-center text-xs text-amber-950"
          : "border-b border-destructive/30 bg-destructive/10 px-4 py-1.5 text-center text-xs text-destructive"
      }
    >
      {!online
        ? "Sin conexión. Los formularios se guardan en este dispositivo (IndexedDB) y se enviarán al reconectar."
        : `Hay ${pending} operación(es) pendiente(s) de sincronizar con el servidor…`}
    </div>
  );
}
