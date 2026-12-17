export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      config_pago: {
        Row: {
          id: number
          instrucciones: string
          qr_url: string | null
          updated_at: string
        }
        Insert: {
          id?: number
          instrucciones?: string
          qr_url?: string | null
          updated_at?: string
        }
        Update: {
          id?: number
          instrucciones?: string
          qr_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pedido_comprobantes: {
        Row: {
          created_at: string
          file_path: string | null
          id: string
          nota: string | null
          pedido_id: string
          recibido_at: string
          resultado: Database["public"]["Enums"]["comprobante_resultado"]
          validado_por: string | null
        }
        Insert: {
          created_at?: string
          file_path?: string | null
          id?: string
          nota?: string | null
          pedido_id: string
          recibido_at?: string
          resultado?: Database["public"]["Enums"]["comprobante_resultado"]
          validado_por?: string | null
        }
        Update: {
          created_at?: string
          file_path?: string | null
          id?: string
          nota?: string | null
          pedido_id?: string
          recibido_at?: string
          resultado?: Database["public"]["Enums"]["comprobante_resultado"]
          validado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pedido_comprobantes_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_eventos: {
        Row: {
          accion: string
          actor_id: string | null
          actor_role: Database["public"]["Enums"]["app_role"] | null
          created_at: string
          detalle: string | null
          from_status: Database["public"]["Enums"]["pedido_status"] | null
          id: string
          pedido_id: string
          to_status: Database["public"]["Enums"]["pedido_status"] | null
        }
        Insert: {
          accion: string
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          created_at?: string
          detalle?: string | null
          from_status?: Database["public"]["Enums"]["pedido_status"] | null
          id?: string
          pedido_id: string
          to_status?: Database["public"]["Enums"]["pedido_status"] | null
        }
        Update: {
          accion?: string
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          created_at?: string
          detalle?: string | null
          from_status?: Database["public"]["Enums"]["pedido_status"] | null
          id?: string
          pedido_id?: string
          to_status?: Database["public"]["Enums"]["pedido_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "pedido_eventos_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_lineas: {
        Row: {
          cantidad: number
          cantidad_real: number | null
          codigo_plu: string
          empaque: string | null
          id: string
          nombre: string
          orden: number
          pedido_id: string
          precio_unitario: number
          precio_carne_kg: number | null
          preparacion: string | null
          servicio_codigo: string | null
          servicio_nombre: string | null
          servicio_precio_kg: number
          unidad: Database["public"]["Enums"]["unidad_medida"]
        }
        Insert: {
          cantidad?: number
          cantidad_real?: number | null
          codigo_plu: string
          empaque?: string | null
          id?: string
          nombre: string
          orden?: number
          pedido_id: string
          precio_unitario?: number
          precio_carne_kg?: number | null
          preparacion?: string | null
          servicio_codigo?: string | null
          servicio_nombre?: string | null
          servicio_precio_kg?: number
          unidad?: Database["public"]["Enums"]["unidad_medida"]
        }
        Update: {
          cantidad?: number
          cantidad_real?: number | null
          codigo_plu?: string
          empaque?: string | null
          id?: string
          nombre?: string
          orden?: number
          pedido_id?: string
          precio_unitario?: number
          precio_carne_kg?: number | null
          preparacion?: string | null
          servicio_codigo?: string | null
          servicio_nombre?: string | null
          servicio_precio_kg?: number
          unidad?: Database["public"]["Enums"]["unidad_medida"]
        }
        Relationships: [
          {
            foreignKeyName: "pedido_lineas_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos: {
        Row: {
          archived_at: string | null
          client_notified_at: string | null
          cliente_barrio: string | null
          cliente_cedula: string | null
          cliente_chat_id: string | null
          cliente_ciudad: string | null
          cliente_direccion: string | null
          cliente_nombre: string
          cliente_telefono: string | null
          codigo: string
          comercial_codigo: string | null
          comercial_id: string | null
          comercial_nombre: string | null
          created_at: string
          despostador_codigo: string | null
          despostador_id: string | null
          despostador_nombre: string | null
          id: string
          inventario_reservado: boolean
          monto_estimado: number
          monto_pagado: number | null
          notas_comercial: string | null
          notas_contable: string | null
          novedades_carnicero: string | null
          origen: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at: string | null
          preferencia_peso: Database["public"]["Enums"]["preferencia_peso"] | null
          prep_done_at: string | null
          proof_received_at: string | null
          released_at: string | null
          ruta_id: string | null
          ruta_nombre: string | null
          despacho: Json | null
          despacho_formato: string | null
          despachado_at: string | null
          despachado_por: string | null
          status: Database["public"]["Enums"]["pedido_status"]
          status_changed_at: string
          updated_at: string
          verified_at: string | null
        }
        Insert: {
          archived_at?: string | null
          client_notified_at?: string | null
          cliente_barrio?: string | null
          cliente_cedula?: string | null
          cliente_chat_id?: string | null
          cliente_ciudad?: string | null
          cliente_direccion?: string | null
          cliente_nombre?: string
          cliente_telefono?: string | null
          codigo?: string
          comercial_codigo?: string | null
          comercial_id?: string | null
          comercial_nombre?: string | null
          created_at?: string
          despostador_codigo?: string | null
          despostador_id?: string | null
          despostador_nombre?: string | null
          id?: string
          inventario_reservado?: boolean
          monto_estimado?: number
          monto_pagado?: number | null
          notas_comercial?: string | null
          notas_contable?: string | null
          novedades_carnicero?: string | null
          origen?: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at?: string | null
          preferencia_peso?: Database["public"]["Enums"]["preferencia_peso"] | null
          prep_done_at?: string | null
          proof_received_at?: string | null
          released_at?: string | null
          ruta_id?: string | null
          ruta_nombre?: string | null
          despacho?: Json | null
          despacho_formato?: string | null
          despachado_at?: string | null
          despachado_por?: string | null
          status?: Database["public"]["Enums"]["pedido_status"]
          status_changed_at?: string
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          archived_at?: string | null
          client_notified_at?: string | null
          cliente_barrio?: string | null
          cliente_cedula?: string | null
          cliente_chat_id?: string | null
          cliente_ciudad?: string | null
          cliente_direccion?: string | null
          cliente_nombre?: string
          cliente_telefono?: string | null
          codigo?: string
          comercial_codigo?: string | null
          comercial_id?: string | null
          comercial_nombre?: string | null
          created_at?: string
          despostador_codigo?: string | null
          despostador_id?: string | null
          despostador_nombre?: string | null
          id?: string
          inventario_reservado?: boolean
          monto_estimado?: number
          monto_pagado?: number | null
          notas_comercial?: string | null
          notas_contable?: string | null
          novedades_carnicero?: string | null
          origen?: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at?: string | null
          preferencia_peso?: Database["public"]["Enums"]["preferencia_peso"] | null
          prep_done_at?: string | null
          proof_received_at?: string | null
          released_at?: string | null
          ruta_id?: string | null
          ruta_nombre?: string | null
          despacho?: Json | null
          despacho_formato?: string | null
          despachado_at?: string | null
          despachado_por?: string | null
          status?: Database["public"]["Enums"]["pedido_status"]
          status_changed_at?: string
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      rutas: {
        Row: {
          id: string
          nombre: string
          ciudades: string[]
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          nombre: string
          ciudades?: string[]
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          nombre?: string
          ciudades?: string[]
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      catalogo_cortes: {
        Row: {
          codigo_plu: string
          nombre: string
          unidad: Database["public"]["Enums"]["unidad_medida"]
          precio: number
          precio_updated_at: string
          stock: number
          reserved: number
          updated_at: string
          porcentaje_canal: number
        }
        Insert: {
          codigo_plu: string
          nombre: string
          unidad?: Database["public"]["Enums"]["unidad_medida"]
          precio?: number
          precio_updated_at?: string
          stock?: number
          reserved?: number
          updated_at?: string
          porcentaje_canal?: number
        }
        Update: {
          codigo_plu?: string
          nombre?: string
          unidad?: Database["public"]["Enums"]["unidad_medida"]
          precio?: number
          precio_updated_at?: string
          stock?: number
          reserved?: number
          updated_at?: string
          porcentaje_canal?: number
        }
        Relationships: []
      }
      catalogo_servicios: {
        Row: {
          codigo: string
          nombre: string
          precio_por_kg: number
          updated_at: string
        }
        Insert: {
          codigo: string
          nombre: string
          precio_por_kg?: number
          updated_at?: string
        }
        Update: {
          codigo?: string
          nombre?: string
          precio_por_kg?: number
          updated_at?: string
        }
        Relationships: []
      }
      proyeccion_dia: {
        Row: {
          fecha: string
          updated_at: string
          updated_by: string | null
          canales: number
          peso_promedio_canal: number
        }
        Insert: {
          fecha: string
          updated_at?: string
          updated_by?: string | null
          canales?: number
          peso_promedio_canal?: number
        }
        Update: {
          fecha?: string
          updated_at?: string
          updated_by?: string | null
          canales?: number
          peso_promedio_canal?: number
        }
        Relationships: []
      }
      proyeccion_dia_lineas: {
        Row: {
          fecha: string
          codigo_plu: string
          nombre: string
          unidad: Database["public"]["Enums"]["unidad_medida"]
          existen: number
          desposte: number
          proyectado: number
          porcentaje_canal: number
        }
        Insert: {
          fecha: string
          codigo_plu: string
          nombre: string
          unidad?: Database["public"]["Enums"]["unidad_medida"]
          existen?: number
          desposte?: number
          proyectado?: number
          porcentaje_canal?: number
        }
        Update: {
          fecha?: string
          codigo_plu?: string
          nombre?: string
          unidad?: Database["public"]["Enums"]["unidad_medida"]
          existen?: number
          desposte?: number
          proyectado?: number
          porcentaje_canal?: number
        }
        Relationships: []
      }
      inventario_real_registros: {
        Row: {
          id: string
          fecha: string
          codigo_plu: string
          kilos: number
          nota: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          fecha: string
          codigo_plu: string
          kilos: number
          nota?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          fecha?: string
          codigo_plu?: string
          kilos?: number
          nota?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          codigo_operario: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
        }
        Insert: {
          active?: boolean
          codigo_operario?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
        }
        Update: {
          active?: boolean
          codigo_operario?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _insertar_lineas: {
        Args: { p_lineas: Json; p_pedido: string }
        Returns: undefined
      }
      _recalcular_monto: { Args: { p_pedido: string }; Returns: undefined }
      actualizar_cantidad_real: {
        Args: { p_cantidad: number; p_linea: string }
        Returns: undefined
      }
      actualizar_config_pago: {
        Args: { p_instrucciones: string; p_qr_url: string }
        Returns: undefined
      }
      actualizar_nota: {
        Args: { p_campo: string; p_pedido: string; p_valor: string }
        Returns: {
          archived_at: string | null
          client_notified_at: string | null
          cliente_barrio: string | null
          cliente_cedula: string | null
          cliente_chat_id: string | null
          cliente_ciudad: string | null
          cliente_direccion: string | null
          cliente_nombre: string
          cliente_telefono: string | null
          codigo: string
          created_at: string
          id: string
          monto_estimado: number
          monto_pagado: number | null
          notas_comercial: string | null
          notas_contable: string | null
          novedades_carnicero: string | null
          origen: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at: string | null
          prep_done_at: string | null
          proof_received_at: string | null
          released_at: string | null
          status: Database["public"]["Enums"]["pedido_status"]
          status_changed_at: string
          updated_at: string
          verified_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pedidos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      actualizar_pedido: {
        Args: {
          p_cliente: Json
          p_lineas?: Json
          p_notas_comercial?: string
          p_pedido: string
          p_preferencia_peso?: Database["public"]["Enums"]["preferencia_peso"] | null
        }
        Returns: {
          archived_at: string | null
          client_notified_at: string | null
          cliente_barrio: string | null
          cliente_cedula: string | null
          cliente_chat_id: string | null
          cliente_ciudad: string | null
          cliente_direccion: string | null
          cliente_nombre: string
          cliente_telefono: string | null
          codigo: string
          created_at: string
          id: string
          monto_estimado: number
          monto_pagado: number | null
          notas_comercial: string | null
          notas_contable: string | null
          novedades_carnicero: string | null
          origen: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at: string | null
          prep_done_at: string | null
          proof_received_at: string | null
          released_at: string | null
          status: Database["public"]["Enums"]["pedido_status"]
          status_changed_at: string
          updated_at: string
          verified_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pedidos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_active: {
        Args: { p_active: boolean; p_user: string }
        Returns: undefined
      }
      admin_set_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user: string
        }
        Returns: undefined
      }
      actualizar_perfil_operario: {
        Args: { p_full_name: string; p_codigo: string }
        Returns: {
          active: boolean
          codigo_operario: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
        }
      }
      asignar_despostador: {
        Args: { p_pedido: string; p_user: string }
        Returns: Database["public"]["Tables"]["pedidos"]["Row"]
      }
      contable_set_precio: {
        Args: { p_plu: string; p_precio: number }
        Returns: Database["public"]["Tables"]["catalogo_cortes"]["Row"]
      }
      admin_set_precio: {
        Args: { p_plu: string; p_precio: number }
        Returns: Database["public"]["Tables"]["catalogo_cortes"]["Row"]
      }
      admin_set_servicio_precio: {
        Args: { p_codigo: string; p_precio: number }
        Returns: Database["public"]["Tables"]["catalogo_servicios"]["Row"]
      }
      comercial_upsert_ruta: {
        Args: { p_nombre: string; p_ciudades: string[]; p_id?: string }
        Returns: Database["public"]["Tables"]["rutas"]["Row"]
      }
      comercial_delete_ruta: {
        Args: { p_id: string }
        Returns: undefined
      }
      despachador_verificar_empaque: {
        Args: { p_pedido: string }
        Returns: Database["public"]["Tables"]["pedidos"]["Row"]
      }
      despachador_marcar_listo: {
        Args: { p_pedido: string; p_formato: string; p_despacho: Json }
        Returns: Database["public"]["Tables"]["pedidos"]["Row"]
      }
      admin_upsert_proyeccion: {
        Args: {
          p_fecha: string
          p_lineas: Json
          p_canales?: number
          p_peso_promedio_canal?: number
        }
        Returns: Database["public"]["Tables"]["proyeccion_dia"]["Row"]
      }
      inventario_stock_neto_dia: {
        Args: { p_fecha?: string }
        Returns: { codigo_plu: string; kilos: number }[]
      }
      dia_disponibilidad: {
        Args: { p_fecha?: string }
        Returns: {
          fecha_ops: string
          fecha_proyeccion: string
          codigo_plu: string
          nombre: string
          unidad: Database["public"]["Enums"]["unidad_medida"]
          existen: number
          desposte: number
          proyectado: number
          vendido: number
          disponible: number
          real_kg: number
          desfase: number
          avance_pct: number
          proyeccion_updated_at: string
        }[]
      }
      inventario_registrar_real: {
        Args: { p_codigo_plu: string; p_kilos: number; p_fecha?: string; p_nota?: string }
        Returns: Database["public"]["Tables"]["inventario_real_registros"]["Row"]
      }
      inventario_set_stock: {
        Args: { p_plu: string; p_stock: number }
        Returns: Database["public"]["Tables"]["catalogo_cortes"]["Row"]
      }
      crear_pedido: {
        Args: {
          p_cliente: Json
          p_lineas: Json
          p_notas?: string
          p_origen: Database["public"]["Enums"]["pedido_origen"]
          p_preferencia_peso?: Database["public"]["Enums"]["preferencia_peso"] | null
        }
        Returns: {
          archived_at: string | null
          client_notified_at: string | null
          cliente_barrio: string | null
          cliente_cedula: string | null
          cliente_chat_id: string | null
          cliente_ciudad: string | null
          cliente_direccion: string | null
          cliente_nombre: string
          cliente_telefono: string | null
          codigo: string
          created_at: string
          id: string
          monto_estimado: number
          monto_pagado: number | null
          notas_comercial: string | null
          notas_contable: string | null
          novedades_carnicero: string | null
          origen: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at: string | null
          prep_done_at: string | null
          proof_received_at: string | null
          released_at: string | null
          status: Database["public"]["Enums"]["pedido_status"]
          status_changed_at: string
          updated_at: string
          verified_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pedidos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_app_role: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      registrar_comprobante: {
        Args: { p_file_path?: string; p_nota?: string; p_pedido: string }
        Returns: {
          archived_at: string | null
          client_notified_at: string | null
          cliente_barrio: string | null
          cliente_cedula: string | null
          cliente_chat_id: string | null
          cliente_ciudad: string | null
          cliente_direccion: string | null
          cliente_nombre: string
          cliente_telefono: string | null
          codigo: string
          created_at: string
          id: string
          monto_estimado: number
          monto_pagado: number | null
          notas_comercial: string | null
          notas_contable: string | null
          novedades_carnicero: string | null
          origen: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at: string | null
          prep_done_at: string | null
          proof_received_at: string | null
          released_at: string | null
          status: Database["public"]["Enums"]["pedido_status"]
          status_changed_at: string
          updated_at: string
          verified_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pedidos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      verificar_stock: {
        Args: {
          p_ajustes: Json
          p_novedades?: string
          p_pedido: string
        }
        Returns: {
          archived_at: string | null
          client_notified_at: string | null
          cliente_barrio: string | null
          cliente_cedula: string | null
          cliente_chat_id: string | null
          cliente_ciudad: string | null
          cliente_direccion: string | null
          cliente_nombre: string
          cliente_telefono: string | null
          codigo: string
          created_at: string
          id: string
          monto_estimado: number
          monto_pagado: number | null
          notas_comercial: string | null
          notas_contable: string | null
          novedades_carnicero: string | null
          origen: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at: string | null
          prep_done_at: string | null
          proof_received_at: string | null
          released_at: string | null
          status: Database["public"]["Enums"]["pedido_status"]
          status_changed_at: string
          updated_at: string
          verified_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pedidos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      transicionar_pedido: {
        Args: {
          p_monto_pagado?: number
          p_nota?: string
          p_pedido: string
          p_to: Database["public"]["Enums"]["pedido_status"]
        }
        Returns: {
          archived_at: string | null
          client_notified_at: string | null
          cliente_barrio: string | null
          cliente_cedula: string | null
          cliente_chat_id: string | null
          cliente_ciudad: string | null
          cliente_direccion: string | null
          cliente_nombre: string
          cliente_telefono: string | null
          codigo: string
          created_at: string
          id: string
          monto_estimado: number
          monto_pagado: number | null
          notas_comercial: string | null
          notas_contable: string | null
          novedades_carnicero: string | null
          origen: Database["public"]["Enums"]["pedido_origen"]
          payment_requested_at: string | null
          prep_done_at: string | null
          proof_received_at: string | null
          released_at: string | null
          status: Database["public"]["Enums"]["pedido_status"]
          status_changed_at: string
          updated_at: string
          verified_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pedidos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "general" | "comercial" | "contable" | "carnicero" | "despachador" | "inventario"
      comprobante_resultado: "pendiente" | "aceptado" | "rechazado"
      pedido_origen: "bot" | "comercial_manual"
      preferencia_peso: "por_debajo" | "por_encima"
      pedido_status:
        | "capturado"
        | "verificado_comercial"
        | "stock_verificado"
        | "pago_marcado"
        | "pago_solicitado"
        | "comprobante_recibido"
        | "liberado_produccion"
        | "por_despachar"
        | "listo_despacho"
        | "notificado_cliente"
        | "archivado"
        | "en_correccion"
        | "rechazado"
        | "cancelado"
      unidad_medida: "KG" | "UND"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["general", "comercial", "contable", "carnicero", "despachador", "inventario"],
      comprobante_resultado: ["pendiente", "aceptado", "rechazado"],
      pedido_origen: ["bot", "comercial_manual"],
      preferencia_peso: ["por_debajo", "por_encima"],
      pedido_status: [
        "capturado",
        "verificado_comercial",
        "stock_verificado",
        "pago_marcado",
        "pago_solicitado",
        "comprobante_recibido",
        "liberado_produccion",
        "por_despachar",
        "listo_despacho",
        "notificado_cliente",
        "archivado",
        "en_correccion",
        "rechazado",
        "cancelado",
      ],
      unidad_medida: ["KG", "UND"],
    },
  },
} as const
