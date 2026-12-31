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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      carousel_products: {
        Row: {
          brand: string
          id: string
          image: string
          level: string
          likes: number
          price: number
          rating: number
          reviews: number
          sold: number
          sort_order: number
          tag: string
          title: string
        }
        Insert: {
          brand?: string
          id?: string
          image?: string
          level?: string
          likes?: number
          price?: number
          rating?: number
          reviews?: number
          sold?: number
          sort_order?: number
          tag?: string
          title?: string
        }
        Update: {
          brand?: string
          id?: string
          image?: string
          level?: string
          likes?: number
          price?: number
          rating?: number
          reviews?: number
          sold?: number
          sort_order?: number
          tag?: string
          title?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          conversation_id: string
          deleted_for_all: boolean
          file_name: string | null
          file_type: string | null
          file_url: string | null
          id: string
          read: boolean
          sender_id: string
          sender_name: string
          text: string
          timestamp: string
        }
        Insert: {
          conversation_id: string
          deleted_for_all?: boolean
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          read?: boolean
          sender_id: string
          sender_name?: string
          text?: string
          timestamp?: string
        }
        Update: {
          conversation_id?: string
          deleted_for_all?: boolean
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          read?: boolean
          sender_id?: string
          sender_name?: string
          text?: string
          timestamp?: string
        }
        Relationships: []
      }
      event_assignments: {
        Row: {
          assigned_at: string
          event_position: number | null
          event_type: string
          id: string
          lose_segment_index: number | null
          spin_count: number
          spin_outcome: string | null
          user_id: string
          win_segment_index: number | null
        }
        Insert: {
          assigned_at?: string
          event_position?: number | null
          event_type: string
          id?: string
          lose_segment_index?: number | null
          spin_count?: number
          spin_outcome?: string | null
          user_id: string
          win_segment_index?: number | null
        }
        Update: {
          assigned_at?: string
          event_position?: number | null
          event_type?: string
          id?: string
          lose_segment_index?: number | null
          spin_count?: number
          spin_outcome?: string | null
          user_id?: string
          win_segment_index?: number | null
        }
        Relationships: []
      }
      event_claims: {
        Row: {
          claimed_at: string
          event_type: string
          id: string
          reward_amount: number
          user_id: string
        }
        Insert: {
          claimed_at?: string
          event_type?: string
          id?: string
          reward_amount?: number
          user_id: string
        }
        Update: {
          claimed_at?: string
          event_type?: string
          id?: string
          reward_amount?: number
          user_id?: string
        }
        Relationships: []
      }
      spin_assignments: {
        Row: {
          consumed: boolean
          consumed_at: string | null
          created_at: string
          custom_reward_amount: number | null
          custom_win_amount: number | null
          forced_mode: string
          id: string
          spun_at: string | null
          spun_reward_amount: number | null
          spun_segment_label: string | null
          spun_target_position: number | null
          submission_position: number | null
          target_position: number | null
          user_id: string
          claimed_balance: number | null
          claimed_on_hold_balance: number | null
          claimed_shortfall: number | null
        }
        Insert: {
          claimed_balance?: number | null
          claimed_on_hold_balance?: number | null
          claimed_shortfall?: number | null
          consumed?: boolean
          consumed_at?: string | null
          created_at?: string
          custom_reward_amount?: number | null
          custom_win_amount?: number | null
          forced_mode?: string
          id?: string
          spun_at?: string | null
          spun_reward_amount?: number | null
          spun_segment_label?: string | null
          spun_target_position?: number | null
          submission_position?: number | null
          target_position?: number | null
          user_id: string
        }
        Update: {
          claimed_balance?: number | null
          claimed_on_hold_balance?: number | null
          claimed_shortfall?: number | null
          consumed?: boolean
          consumed_at?: string | null
          created_at?: string
          custom_reward_amount?: number | null
          custom_win_amount?: number | null
          forced_mode?: string
          id?: string
          spun_at?: string | null
          spun_reward_amount?: number | null
          spun_segment_label?: string | null
          spun_target_position?: number | null
          submission_position?: number | null
          target_position?: number | null
          user_id?: string
        }
        Relationships: []
      }
      landing_images: {
        Row: {
          image_url: string | null
          slot: string
          updated_at: string
        }
        Insert: {
          image_url?: string | null
          slot: string
          updated_at?: string
        }
        Update: {
          image_url?: string | null
          slot?: string
          updated_at?: string
        }
        Relationships: []
      }
      leadership_photos: {
        Row: {
          member_key: string
          photo_url: string | null
          updated_at: string
        }
        Insert: {
          member_key: string
          photo_url?: string | null
          updated_at?: string
        }
        Update: {
          member_key?: string
          photo_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pending_products: {
        Row: {
          commission: number
          cost: number
          created_at: string
          group: string
          id: string
          is_premium: boolean
          product_image: string
          product_index: number
          product_name: string
          profit: number
          second_product: Json | null
          user_id: string
        }
        Insert: {
          commission?: number
          cost?: number
          created_at?: string
          group?: string
          id?: string
          is_premium?: boolean
          product_image?: string
          product_index?: number
          product_name?: string
          profit?: number
          second_product?: Json | null
          user_id: string
        }
        Update: {
          commission?: number
          cost?: number
          created_at?: string
          group?: string
          id?: string
          is_premium?: boolean
          product_image?: string
          product_index?: number
          product_name?: string
          profit?: number
          second_product?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          balance: number
          created_at: string
          credit_score: number
          email: string
          id: string
          invitation_code: string
          is_training: boolean
          joined_at: string
          location: string | null
          membership: string
          name: string
          negative_cleared: boolean
          on_hold_balance: number
          phone: string | null
          referral_commission_enabled: boolean
          referred_by: string | null
          role: string
          status: string
          today_earnings: number
          transaction_password: string
          updated_at: string
          user_id: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          balance?: number
          created_at?: string
          credit_score?: number
          email: string
          id?: string
          invitation_code: string
          is_training?: boolean
          joined_at?: string
          location?: string | null
          membership?: string
          name: string
          negative_cleared?: boolean
          on_hold_balance?: number
          phone?: string | null
          referral_commission_enabled?: boolean
          referred_by?: string | null
          role?: string
          status?: string
          today_earnings?: number
          transaction_password?: string
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          balance?: number
          created_at?: string
          credit_score?: number
          email?: string
          id?: string
          invitation_code?: string
          is_training?: boolean
          joined_at?: string
          location?: string | null
          membership?: string
          name?: string
          negative_cleared?: boolean
          on_hold_balance?: number
          phone?: string | null
          referral_commission_enabled?: boolean
          referred_by?: string | null
          role?: string
          status?: string
          today_earnings?: number
          transaction_password?: string
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      submissions: {
        Row: {
          commission: number
          cost: number
          group: string
          id: string
          is_premium: boolean
          product_image: string
          product_name: string
          profit: number
          rating: number | null
          review: string | null
          submitted_at: string
          user_id: string
        }
        Insert: {
          commission?: number
          cost?: number
          group?: string
          id?: string
          is_premium?: boolean
          product_image?: string
          product_name?: string
          profit?: number
          rating?: number | null
          review?: string | null
          submitted_at?: string
          user_id: string
        }
        Update: {
          commission?: number
          cost?: number
          group?: string
          id?: string
          is_premium?: boolean
          product_image?: string
          product_name?: string
          profit?: number
          rating?: number | null
          review?: string | null
          submitted_at?: string
          user_id?: string
        }
        Relationships: []
      }
      task_assignments: {
        Row: {
          assigned_group: string
          created_at: string
          id: string
          max_submissions: number
          membership: string
          premium_product: Json | null
          premium_tasks: number
          updated_at: string
          user_id: string
          user_name: string
        }
        Insert: {
          assigned_group?: string
          created_at?: string
          id?: string
          max_submissions?: number
          membership?: string
          premium_product?: Json | null
          premium_tasks?: number
          updated_at?: string
          user_id: string
          user_name?: string
        }
        Update: {
          assigned_group?: string
          created_at?: string
          id?: string
          max_submissions?: number
          membership?: string
          premium_product?: Json | null
          premium_tasks?: number
          updated_at?: string
          user_id?: string
          user_name?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          created_at: string
          crypto: string
          date: string
          id: string
          proof_image: string | null
          status: string
          tracking: string
          tx_hash: string
          type: string
          upgrade_to: string | null
          user_id: string
          user_name: string
          wallet_address: string | null
        }
        Insert: {
          amount?: number
          created_at?: string
          crypto?: string
          date?: string
          id?: string
          proof_image?: string | null
          status?: string
          tracking?: string
          tx_hash?: string
          type?: string
          upgrade_to?: string | null
          user_id: string
          user_name?: string
          wallet_address?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          crypto?: string
          date?: string
          id?: string
          proof_image?: string | null
          status?: string
          tracking?: string
          tx_hash?: string
          type?: string
          upgrade_to?: string | null
          user_id?: string
          user_name?: string
          wallet_address?: string | null
        }
        Relationships: []
      }
      upgrade_requests: {
        Row: {
          current_level: string
          id: string
          requested_at: string
          status: string
          target_level: string
          user_id: string
          user_name: string
        }
        Insert: {
          current_level: string
          id?: string
          requested_at?: string
          status?: string
          target_level: string
          user_id: string
          user_name?: string
        }
        Update: {
          current_level?: string
          id?: string
          requested_at?: string
          status?: string
          target_level?: string
          user_id?: string
          user_name?: string
        }
        Relationships: []
      }
      upgrade_targets: {
        Row: {
          id: string
          set_at: string
          target_level: string
          user_id: string
        }
        Insert: {
          id?: string
          set_at?: string
          target_level: string
          user_id: string
        }
        Update: {
          id?: string
          set_at?: string
          target_level?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: string
          user_id: string
        }
        Insert: {
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      warehouse_edits: {
        Row: {
          commission: number
          day: number
          description: string
          grp: string
          id: string
          image: string
          is_added: boolean
          is_deleted: boolean
          level: string
          name: string
          price: number
          updated_at: string
        }
        Insert: {
          commission?: number
          day: number
          description?: string
          grp: string
          id: string
          image?: string
          is_added?: boolean
          is_deleted?: boolean
          level: string
          name?: string
          price?: number
          updated_at?: string
        }
        Update: {
          commission?: number
          day?: number
          description?: string
          grp?: string
          id?: string
          image?: string
          is_added?: boolean
          is_deleted?: boolean
          level?: string
          name?: string
          price?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_spin_assignment: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance: number
          on_hold_balance: number
          reward_amount: number
          segment_label: string
          shortfall: number
          target_position: number
          won: boolean
        }[]
      }
      consume_spin_assignment: {
        Args: Record<PropertyKey, never>
        Returns: {
          reward_amount: number
          segment_label: string
          target_position: number
          won: boolean
        }[]
      }
      spin_spin_assignment: {
        Args: Record<PropertyKey, never>
        Returns: {
          reward_amount: number
          segment_label: string
          target_position: number
          won: boolean
        }[]
      }
      has_role: { Args: { _role: string; _user_id: string }; Returns: boolean }
      is_admin_or_super_admin: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
