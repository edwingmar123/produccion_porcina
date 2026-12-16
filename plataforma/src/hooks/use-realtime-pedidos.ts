import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";

/** Keeps every queue and detail view live when any pedido changes. */
export function useRealtimePedidos() {
  const queryClient = useQueryClient();
  useEffect(() => {
    // Demo: el bot escribe en el servidor; poll cada 5s para que Comercial vea pedidos nuevos.
    if (isDemoMode()) {
      const id = setInterval(() => {
        void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
        void queryClient.invalidateQueries({ queryKey: ["dia-disponibilidad"] });
        void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
      }, 5_000);
      return () => clearInterval(id);
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
        void queryClient.invalidateQueries({ queryKey: ["pedido"] });
        void queryClient.invalidateQueries({ queryKey: ["dia-disponibilidad"] });
        void queryClient.invalidateQueries({ queryKey: ["catalogo-cortes"] });
        void queryClient.invalidateQueries({ queryKey: ["catalogo-servicios"] });
      }, 300);
    };
    const channel = supabase
      .channel(`pedidos-live-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "pedidos" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "pedido_eventos" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "proyeccion_dia" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "proyeccion_dia_lineas" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "inventario_real_registros" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "catalogo_cortes" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "catalogo_servicios" }, refresh)
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);
}
