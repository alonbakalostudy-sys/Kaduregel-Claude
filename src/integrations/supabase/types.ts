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
      field_hides: {
        Row: {
          created_at: string
          field_id: string
          hide_for_everyone: boolean
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          field_id: string
          hide_for_everyone?: boolean
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          field_id?: string
          hide_for_everyone?: boolean
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      field_participants: {
        Row: {
          adder_participant_id: string | null
          approved_at: string | null
          approved_by: string | null
          can_edit_stats: boolean
          confirmed: boolean
          created_at: string
          field_id: string
          id: string
          is_co_admin: boolean
          is_payment_collector: boolean
          is_team_manager: boolean
          manual_player_id: string | null
          paid: boolean
          reminded_confirm_at: string | null
          reminded_pay_at: string | null
          requested_message: string | null
          status: string
          team: string
          team_key: string | null
          user_id: string | null
        }
        Insert: {
          adder_participant_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          can_edit_stats?: boolean
          confirmed?: boolean
          created_at?: string
          field_id: string
          id?: string
          is_co_admin?: boolean
          is_payment_collector?: boolean
          is_team_manager?: boolean
          manual_player_id?: string | null
          paid?: boolean
          reminded_confirm_at?: string | null
          reminded_pay_at?: string | null
          requested_message?: string | null
          status?: string
          team?: string
          team_key?: string | null
          user_id?: string | null
        }
        Update: {
          adder_participant_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          can_edit_stats?: boolean
          confirmed?: boolean
          created_at?: string
          field_id?: string
          id?: string
          is_co_admin?: boolean
          is_payment_collector?: boolean
          is_team_manager?: boolean
          manual_player_id?: string | null
          paid?: boolean
          reminded_confirm_at?: string | null
          reminded_pay_at?: string | null
          requested_message?: string | null
          status?: string
          team?: string
          team_key?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "field_participants_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "fields"
            referencedColumns: ["id"]
          },
        ]
      }
      field_teams: {
        Row: {
          color: string
          created_at: string
          display_order: number
          field_id: string
          id: string
          is_playing: boolean
          name: string
          score: number
          team_key: string
        }
        Insert: {
          color?: string
          created_at?: string
          display_order?: number
          field_id: string
          id?: string
          is_playing?: boolean
          name: string
          score?: number
          team_key: string
        }
        Update: {
          color?: string
          created_at?: string
          display_order?: number
          field_id?: string
          id?: string
          is_playing?: boolean
          name?: string
          score?: number
          team_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_teams_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "fields"
            referencedColumns: ["id"]
          },
        ]
      }
      fields: {
        Row: {
          admin_message: string | null
          created_at: string
          created_by: string
          desired_player_count: number | null
          game_date: string
          id: string
          invite_token: string
          location: string | null
          name: string
          next_game_index: number
          score_a: number
          score_b: number
          started_at: string | null
          status: string
          team_count: number
          timer_accumulated_ms: number
          timer_running: boolean
          timer_started_at: string | null
          updated_at: string
          visibility: string
          whatsapp_group_url: string | null
        }
        Insert: {
          admin_message?: string | null
          created_at?: string
          created_by: string
          desired_player_count?: number | null
          game_date: string
          id?: string
          invite_token?: string
          location?: string | null
          name: string
          next_game_index?: number
          score_a?: number
          score_b?: number
          started_at?: string | null
          status?: string
          team_count?: number
          timer_accumulated_ms?: number
          timer_running?: boolean
          timer_started_at?: string | null
          updated_at?: string
          visibility?: string
          whatsapp_group_url?: string | null
        }
        Update: {
          admin_message?: string | null
          created_at?: string
          created_by?: string
          desired_player_count?: number | null
          game_date?: string
          id?: string
          invite_token?: string
          location?: string | null
          name?: string
          next_game_index?: number
          score_a?: number
          score_b?: number
          started_at?: string | null
          status?: string
          team_count?: number
          timer_accumulated_ms?: number
          timer_running?: boolean
          timer_started_at?: string | null
          updated_at?: string
          visibility?: string
          whatsapp_group_url?: string | null
        }
        Relationships: []
      }
      friend_requests: {
        Row: {
          addressee_id: string | null
          addressee_phone: string | null
          created_at: string
          id: string
          message: string | null
          requester_id: string
          resolved_at: string | null
          status: string
        }
        Insert: {
          addressee_id?: string | null
          addressee_phone?: string | null
          created_at?: string
          id?: string
          message?: string | null
          requester_id: string
          resolved_at?: string | null
          status?: string
        }
        Update: {
          addressee_id?: string | null
          addressee_phone?: string | null
          created_at?: string
          id?: string
          message?: string | null
          requester_id?: string
          resolved_at?: string | null
          status?: string
        }
        Relationships: []
      }
      friends: {
        Row: {
          created_at: string
          friend_id: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          friend_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          friend_id?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      game_players: {
        Row: {
          game_id: string
          id: string
          result: string
          team: string
          user_id: string
        }
        Insert: {
          game_id: string
          id?: string
          result: string
          team: string
          user_id: string
        }
        Update: {
          game_id?: string
          id?: string
          result?: string
          team?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_players_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      games: {
        Row: {
          duration_ms: number
          field_id: string | null
          field_name: string
          game_index: number
          id: string
          played_at: string
          score_a: number
          score_b: number
          started_at: string | null
        }
        Insert: {
          duration_ms?: number
          field_id?: string | null
          field_name: string
          game_index?: number
          id?: string
          played_at?: string
          score_a: number
          score_b: number
          started_at?: string | null
        }
        Update: {
          duration_ms?: number
          field_id?: string | null
          field_name?: string
          game_index?: number
          id?: string
          played_at?: string
          score_a?: number
          score_b?: number
          started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "games_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "fields"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_deletions: {
        Row: {
          assist_id: string | null
          assist_manual_id: string | null
          assist_name: string | null
          deleted_at: string
          deleted_by: string
          field_id: string
          goalkeeper_id: string | null
          goalkeeper_manual_id: string | null
          id: string
          match_time_ms: number
          real_time: string
          recorded_by: string
          restored: boolean
          restored_at: string | null
          scorer_id: string | null
          scorer_manual_id: string | null
          scorer_name: string | null
          team_key: string
        }
        Insert: {
          assist_id?: string | null
          assist_manual_id?: string | null
          assist_name?: string | null
          deleted_at?: string
          deleted_by: string
          field_id: string
          goalkeeper_id?: string | null
          goalkeeper_manual_id?: string | null
          id?: string
          match_time_ms?: number
          real_time?: string
          recorded_by: string
          restored?: boolean
          restored_at?: string | null
          scorer_id?: string | null
          scorer_manual_id?: string | null
          scorer_name?: string | null
          team_key: string
        }
        Update: {
          assist_id?: string | null
          assist_manual_id?: string | null
          assist_name?: string | null
          deleted_at?: string
          deleted_by?: string
          field_id?: string
          goalkeeper_id?: string | null
          goalkeeper_manual_id?: string | null
          id?: string
          match_time_ms?: number
          real_time?: string
          recorded_by?: string
          restored?: boolean
          restored_at?: string | null
          scorer_id?: string | null
          scorer_manual_id?: string | null
          scorer_name?: string | null
          team_key?: string
        }
        Relationships: []
      }
      goals: {
        Row: {
          assist_id: string | null
          assist_manual_id: string | null
          created_at: string
          field_id: string
          game_index: number
          goalkeeper_id: string | null
          goalkeeper_manual_id: string | null
          id: string
          match_time_ms: number
          real_time: string
          recorded_by: string
          scorer_id: string | null
          scorer_manual_id: string | null
          team_key: string
        }
        Insert: {
          assist_id?: string | null
          assist_manual_id?: string | null
          created_at?: string
          field_id: string
          game_index?: number
          goalkeeper_id?: string | null
          goalkeeper_manual_id?: string | null
          id?: string
          match_time_ms?: number
          real_time?: string
          recorded_by: string
          scorer_id?: string | null
          scorer_manual_id?: string | null
          team_key: string
        }
        Update: {
          assist_id?: string | null
          assist_manual_id?: string | null
          created_at?: string
          field_id?: string
          game_index?: number
          goalkeeper_id?: string | null
          goalkeeper_manual_id?: string | null
          id?: string
          match_time_ms?: number
          real_time?: string
          recorded_by?: string
          scorer_id?: string | null
          scorer_manual_id?: string | null
          team_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_assist_manual_id_fkey"
            columns: ["assist_manual_id"]
            isOneToOne: false
            referencedRelation: "manual_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_goalkeeper_manual_id_fkey"
            columns: ["goalkeeper_manual_id"]
            isOneToOne: false
            referencedRelation: "manual_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_scorer_manual_id_fkey"
            columns: ["scorer_manual_id"]
            isOneToOne: false
            referencedRelation: "manual_players"
            referencedColumns: ["id"]
          },
        ]
      }
      manual_players: {
        Row: {
          claimed_by: string | null
          created_at: string
          created_by: string
          elo: number
          email: string | null
          id: string
          last_added_at: string
          last_added_field_id: string | null
          losses: number
          nickname: string
          phone: string | null
          ties: number
          wins: number
        }
        Insert: {
          claimed_by?: string | null
          created_at?: string
          created_by: string
          elo?: number
          email?: string | null
          id?: string
          last_added_at?: string
          last_added_field_id?: string | null
          losses?: number
          nickname: string
          phone?: string | null
          ties?: number
          wins?: number
        }
        Update: {
          claimed_by?: string | null
          created_at?: string
          created_by?: string
          elo?: number
          email?: string | null
          id?: string
          last_added_at?: string
          last_added_field_id?: string | null
          losses?: number
          nickname?: string
          phone?: string | null
          ties?: number
          wins?: number
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          field_id: string | null
          id: string
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          field_id?: string | null
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          field_id?: string | null
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      phone_suggestions: {
        Row: {
          approved_by_subject: boolean
          created_at: string
          id: string
          phone: string
          subject_manual_id: string | null
          subject_user_id: string | null
          suggested_by: string
        }
        Insert: {
          approved_by_subject?: boolean
          created_at?: string
          id?: string
          phone: string
          subject_manual_id?: string | null
          subject_user_id?: string | null
          suggested_by: string
        }
        Update: {
          approved_by_subject?: boolean
          created_at?: string
          id?: string
          phone?: string
          subject_manual_id?: string | null
          subject_user_id?: string | null
          suggested_by?: string
        }
        Relationships: []
      }
      phone_verifications: {
        Row: {
          created_at: string
          id: string
          method: string
          phone: string
          subject_manual_id: string | null
          subject_user_id: string | null
          verified_by: string
        }
        Insert: {
          created_at?: string
          id?: string
          method?: string
          phone: string
          subject_manual_id?: string | null
          subject_user_id?: string | null
          verified_by: string
        }
        Update: {
          created_at?: string
          id?: string
          method?: string
          phone?: string
          subject_manual_id?: string | null
          subject_user_id?: string | null
          verified_by?: string
        }
        Relationships: []
      }
      player_events: {
        Row: {
          created_at: string
          event_type: string
          field_id: string
          game_index: number
          goal_id: string | null
          id: string
          manual_player_id: string | null
          match_time_ms: number
          real_time: string
          team_key: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event_type: string
          field_id: string
          game_index?: number
          goal_id?: string | null
          id?: string
          manual_player_id?: string | null
          match_time_ms?: number
          real_time?: string
          team_key: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          field_id?: string
          game_index?: number
          goal_id?: string | null
          id?: string
          manual_player_id?: string | null
          match_time_ms?: number
          real_time?: string
          team_key?: string
          user_id?: string | null
        }
        Relationships: []
      }
      player_ratings: {
        Row: {
          created_at: string
          id: string
          rater_id: string
          rating: number
          subject_manual_id: string | null
          subject_user_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          rater_id: string
          rating: number
          subject_manual_id?: string | null
          subject_user_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          rater_id?: string
          rating?: number
          subject_manual_id?: string | null
          subject_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_ratings_subject_manual_id_fkey"
            columns: ["subject_manual_id"]
            isOneToOne: false
            referencedRelation: "manual_players"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          elo: number
          id: string
          losses: number
          nickname: string
          phone: string | null
          theme_color: string | null
          ties: number
          updated_at: string
          wins: number
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          elo?: number
          id: string
          losses?: number
          nickname: string
          phone?: string | null
          theme_color?: string | null
          ties?: number
          updated_at?: string
          wins?: number
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          elo?: number
          id?: string
          losses?: number
          nickname?: string
          phone?: string | null
          theme_color?: string | null
          ties?: number
          updated_at?: string
          wins?: number
        }
        Relationships: []
      }
      stat_claims: {
        Row: {
          created_at: string
          id: string
          manual_player_id: string
          resolved_at: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          manual_player_id: string
          resolved_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          manual_player_id?: string
          resolved_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stat_claims_manual_player_id_fkey"
            columns: ["manual_player_id"]
            isOneToOne: false
            referencedRelation: "manual_players"
            referencedColumns: ["id"]
          },
        ]
      }
      timer_events: {
        Row: {
          accumulated_ms: number
          action: string
          created_at: string
          field_id: string
          game_index: number
          id: string
          user_id: string
        }
        Insert: {
          accumulated_ms?: number
          action: string
          created_at?: string
          field_id: string
          game_index?: number
          id?: string
          user_id: string
        }
        Update: {
          accumulated_ms?: number
          action?: string
          created_at?: string
          field_id?: string
          game_index?: number
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timer_events_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "fields"
            referencedColumns: ["id"]
          },
        ]
      }
      user_trust: {
        Row: {
          admin_id: string
          id: string
          target_manual_id: string | null
          target_user_id: string | null
          trusted: boolean
          updated_at: string
        }
        Insert: {
          admin_id: string
          id?: string
          target_manual_id?: string | null
          target_user_id?: string | null
          trusted?: boolean
          updated_at?: string
        }
        Update: {
          admin_id?: string
          id?: string
          target_manual_id?: string | null
          target_user_id?: string | null
          trusted?: boolean
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      are_friends: { Args: { _a: string; _b: string }; Returns: boolean }
      can_end_game: {
        Args: { _field_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_field: {
        Args: { _field_id: string; _user_id: string }
        Returns: boolean
      }
      can_rate_subject: {
        Args: { _rater: string; _subject_manual: string; _subject_user: string }
        Returns: boolean
      }
      can_see_phone: {
        Args: { _subject: string; _viewer: string }
        Returns: boolean
      }
      can_view_field: {
        Args: { _field_id: string; _user_id: string }
        Returns: boolean
      }
      create_field: {
        Args: {
          _admin_message?: string
          _game_date: string
          _location?: string
          _name: string
        }
        Returns: {
          admin_message: string | null
          created_at: string
          created_by: string
          desired_player_count: number | null
          game_date: string
          id: string
          invite_token: string
          location: string | null
          name: string
          next_game_index: number
          score_a: number
          score_b: number
          started_at: string | null
          status: string
          team_count: number
          timer_accumulated_ms: number
          timer_running: boolean
          timer_started_at: string | null
          updated_at: string
          visibility: string
          whatsapp_group_url: string | null
        }
        SetofOptions: {
          from: "*"
          to: "fields"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_field_by_invite: {
        Args: { _token: string }
        Returns: {
          created_by: string
          game_date: string
          id: string
          location: string
          name: string
          status: string
        }[]
      }
      is_field_admin: {
        Args: { _field_id: string; _user_id: string }
        Returns: boolean
      }
      is_field_co_admin: {
        Args: { _field_id: string; _user_id: string }
        Returns: boolean
      }
      is_field_collector: {
        Args: { _field_id: string; _user_id: string }
        Returns: boolean
      }
      is_field_participant: {
        Args: { _field_id: string; _user_id: string }
        Returns: boolean
      }
      is_field_team_manager: {
        Args: { _field_id: string; _user_id: string }
        Returns: boolean
      }
      shared_field: { Args: { _a: string; _b: string }; Returns: boolean }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
