import type { AppRole, PedidoStatus } from "@/lib/pedidos";

export type OpsNotifyPayload = {
  codigo: string;
  cliente?: string | null;
  fromStatus: PedidoStatus | null;
  toStatus: PedidoStatus;
  novedades?: string | null;
};

/** Audio de notificación (estático en plataforma/public/sounds — no va en Postgres). */
const NOTIFY_SOUND_URL = "/sounds/notificacion.mp3";

let notifyAudio: HTMLAudioElement | null = null;

function getNotifyAudio() {
  if (typeof window === "undefined") return null;
  if (!notifyAudio) {
    notifyAudio = new Audio(NOTIFY_SOUND_URL);
    notifyAudio.preload = "auto";
  }
  return notifyAudio;
}

/** Desbloquea el audio tras el primer clic/tecla (políticas de autoplay del navegador). */
export function unlockNotifySound() {
  const audio = getNotifyAudio();
  if (!audio) return;
  const prev = audio.volume;
  audio.volume = 0.001;
  void audio
    .play()
    .then(() => {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = prev || 1;
    })
    .catch(() => {
      audio.volume = prev || 1;
    });
}

function playChime() {
  try {
    const audio = getNotifyAudio();
    if (!audio) return;
    audio.currentTime = 0;
    void audio.play().catch(() => {
      /* autoplay bloqueado hasta interacción del usuario */
    });
  } catch {
    /* ignore unsupported */
  }
}

async function ensurePermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try {
    const p = await Notification.requestPermission();
    return p === "granted";
  } catch {
    return false;
  }
}

function showBrowser(title: string, body: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, tag: `porcicola-${Date.now()}` });
  } catch {
    /* ignore */
  }
}

export type OpsAlert = { title: string; body: string };

type OverlayListener = (alert: OpsAlert | null) => void;

let overlayAlert: OpsAlert | null = null;
const overlayListeners = new Set<OverlayListener>();

export function subscribeOpsOverlay(listener: OverlayListener) {
  overlayListeners.add(listener);
  listener(overlayAlert);
  return () => {
    overlayListeners.delete(listener);
  };
}

export function dismissOpsOverlay() {
  if (!overlayAlert) return;
  overlayAlert = null;
  for (const l of overlayListeners) l(null);
}

function showOpsOverlay(alert: OpsAlert) {
  overlayAlert = alert;
  for (const l of overlayListeners) l(alert);
}

/** Decide si este rol debe enterarse del cambio de estado. */
export function alertForRole(role: AppRole | null | undefined, change: OpsNotifyPayload): OpsAlert | null {
  if (!role) return null;
  const { codigo, cliente, fromStatus, toStatus, novedades } = change;
  const quien = cliente?.trim() ? ` · ${cliente.trim()}` : "";

  // Despostador: llegó pedido para cortar/empacar
  if ((role === "carnicero" || role === "general") && toStatus === "verificado_comercial") {
    return {
      title: "Nuevo pedido para despostaje",
      body: `${codigo}${quien}: elige el pedido, pesa y pulsa «Hecho».`,
    };
  }

  // Contable + Despacho: Despostador cortó y empacó (stock OK)
  if (
    (role === "contable" || role === "despachador" || role === "general") &&
    toStatus === "stock_verificado" &&
    fromStatus === "verificado_comercial"
  ) {
    if (role === "despachador") {
      return {
        title: "Por verificar pedido",
        body: `${codigo}${quien}: desposte terminado. Revisa empaque y corte.`,
      };
    }
    return {
      title: "Desposte listo — verifica pago",
      body: `${codigo}${quien}: cortado y empacado. Pulsa «Pago verificado».`,
    };
  }

  // Despacho: empaque OK → por despachar
  if ((role === "despachador" || role === "general") && toStatus === "por_despachar") {
    return {
      title: "Por despachar",
      body: `${codigo}${quien}: empaque OK. Completa datos de salida y entrega a transportadores.`,
    };
  }

  // Comercial: aviso informativo de stock OK
  if (role === "comercial" && toStatus === "stock_verificado" && fromStatus === "verificado_comercial") {
    return {
      title: "Despostador cortó y empacó",
      body: `${codigo}${quien}: Contable verifica el pago; Despacho revisa la salida.`,
    };
  }

  // Legacy: pago_marcado
  if ((role === "contable" || role === "general") && toStatus === "pago_marcado") {
    return {
      title: "Pago marcado — verifica",
      body: `${codigo}${quien}: confirma con «Pago verificado».`,
    };
  }

  // Despacho: Contable verificó el pago (sigue en por verificar si aún no revisó empaque)
  if ((role === "despachador" || role === "general") && toStatus === "liberado_produccion") {
    return {
      title: "Pago verificado",
      body: `${codigo}${quien}: Contable confirmó el pago. Revisa empaque si aún no lo hiciste.`,
    };
  }

  // Comercial: Contable verificó
  if (role === "comercial" && toStatus === "liberado_produccion") {
    return {
      title: "Pago verificado",
      body: `${codigo}${quien}: Contable confirmó el pago. Despacho sigue el proceso.`,
    };
  }

  // Todos: proceso terminado
  if (toStatus === "listo_despacho") {
    return {
      title: "Pedido despachado",
      body: `${codigo}${quien}: entregado a transportadores / recogida. El proceso acabó.`,
    };
  }

  return null;
}

let permissionAsked = false;

export async function notifyOps(role: AppRole | null | undefined, change: OpsNotifyPayload) {
  const alert = alertForRole(role, change);
  if (!alert) return;
  if (!permissionAsked) {
    permissionAsked = true;
    await ensurePermission();
  }
  playChime();
  showBrowser(alert.title, alert.body);
  showOpsOverlay(alert);
}
