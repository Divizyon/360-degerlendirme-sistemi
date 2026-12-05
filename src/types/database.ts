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
    PostgrestVersion: "17.1"
  }
  deg360: {
    Tables: {
      assignments: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          is_manual: boolean
          last_reminded_at: string | null
          period_id: string
          ratee_id: string
          ratee_team_id: string | null
          rater_id: string | null
          rater_team_id: string | null
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          status: Database["deg360"]["Enums"]["assignment_status"]
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          is_manual?: boolean
          last_reminded_at?: string | null
          period_id: string
          ratee_id: string
          ratee_team_id?: string | null
          rater_id?: string | null
          rater_team_id?: string | null
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          status?: Database["deg360"]["Enums"]["assignment_status"]
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          is_manual?: boolean
          last_reminded_at?: string | null
          period_id?: string
          ratee_id?: string
          ratee_team_id?: string | null
          rater_id?: string | null
          rater_team_id?: string | null
          rater_type?: Database["deg360"]["Enums"]["rater_type"]
          status?: Database["deg360"]["Enums"]["assignment_status"]
        }
        Relationships: [
          {
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_ratee_team_id_fkey"
            columns: ["ratee_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_rater_team_id_fkey"
            columns: ["rater_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      competencies: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          type: Database["deg360"]["Enums"]["competency_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          type: Database["deg360"]["Enums"]["competency_type"]
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          type?: Database["deg360"]["Enums"]["competency_type"]
        }
        Relationships: []
      }
      import_rows: {
        Row: {
          corrected_at: string | null
          corrected_by: string | null
          correction_note: string | null
          id: string
          import_id: string
          issues: NonNullable<Json>
          raw: NonNullable<Json>
          row_number: number
          status: Database["deg360"]["Enums"]["import_row_status"]
        }
        ComputedFields: never
        Insert: {
          corrected_at?: string | null
          corrected_by?: string | null
          correction_note?: string | null
          id?: string
          import_id: string
          issues?: NonNullable<Json>
          raw: NonNullable<Json>
          row_number: number
          status: Database["deg360"]["Enums"]["import_row_status"]
        }
        Update: {
          corrected_at?: string | null
          corrected_by?: string | null
          correction_note?: string | null
          id?: string
          import_id?: string
          issues?: NonNullable<Json>
          raw?: NonNullable<Json>
          row_number?: number
          status?: Database["deg360"]["Enums"]["import_row_status"]
        }
        Relationships: [
          {
            foreignKeyName: "import_rows_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      imports: {
        Row: {
          created_at: string
          file_name: string
          id: string
          period_id: string | null
          row_count: number | null
          source: Database["deg360"]["Enums"]["period_source"]
          status: Database["deg360"]["Enums"]["import_status"]
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          period_id?: string | null
          row_count?: number | null
          source: Database["deg360"]["Enums"]["period_source"]
          status?: Database["deg360"]["Enums"]["import_status"]
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          period_id?: string | null
          row_count?: number | null
          source?: Database["deg360"]["Enums"]["period_source"]
          status?: Database["deg360"]["Enums"]["import_status"]
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "imports_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          period_id: string
          read_at: string | null
          remaining_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          period_id: string
          read_at?: string | null
          remaining_count: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          period_id?: string
          read_at?: string | null
          remaining_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      participant_results: {
        Row: {
          avg_score: number | null
          competency_id: string | null
          computed_at: string
          hidden_by_threshold: boolean
          id: string
          level_id: string | null
          participant_id: string
          period_id: string
          rater_count: number
          rater_type: Database["deg360"]["Enums"]["rater_type"] | null
        }
        ComputedFields: never
        Insert: {
          avg_score?: number | null
          competency_id?: string | null
          computed_at?: string
          hidden_by_threshold?: boolean
          id?: string
          level_id?: string | null
          participant_id: string
          period_id: string
          rater_count: number
          rater_type?: Database["deg360"]["Enums"]["rater_type"] | null
        }
        Update: {
          avg_score?: number | null
          competency_id?: string | null
          computed_at?: string
          hidden_by_threshold?: boolean
          id?: string
          level_id?: string | null
          participant_id?: string
          period_id?: string
          rater_count?: number
          rater_type?: Database["deg360"]["Enums"]["rater_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "participant_results_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_results_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "score_levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      period_questions: {
        Row: {
          bank_question_id: string | null
          body: string
          competency_id: string
          created_at: string
          default_next_question_id: string | null
          id: string
          period_id: string
          position: number
          question_type: Database["deg360"]["Enums"]["question_type"]
        }
        ComputedFields: never
        Insert: {
          bank_question_id?: string | null
          body: string
          competency_id: string
          created_at?: string
          default_next_question_id?: string | null
          id?: string
          period_id: string
          position: number
          question_type: Database["deg360"]["Enums"]["question_type"]
        }
        Update: {
          bank_question_id?: string | null
          body?: string
          competency_id?: string
          created_at?: string
          default_next_question_id?: string | null
          id?: string
          period_id?: string
          position?: number
          question_type?: Database["deg360"]["Enums"]["question_type"]
        }
        Relationships: [
          {
            foreignKeyName: "period_questions_bank_question_id_fkey"
            columns: ["bank_question_id"]
            isOneToOne: false
            referencedRelation: "question_bank"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_questions_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_questions_default_next_question_id_fkey"
            columns: ["default_next_question_id"]
            isOneToOne: false
            referencedRelation: "period_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_questions_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      periods: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          result_status: Database["deg360"]["Enums"]["result_status"]
          results_updated_at: string | null
          source: Database["deg360"]["Enums"]["period_source"]
          sprint_id: string | null
          starts_at: string
          status: Database["deg360"]["Enums"]["period_status"]
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          result_status?: Database["deg360"]["Enums"]["result_status"]
          results_updated_at?: string | null
          source?: Database["deg360"]["Enums"]["period_source"]
          sprint_id?: string | null
          starts_at: string
          status?: Database["deg360"]["Enums"]["period_status"]
          title?: string | null
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          result_status?: Database["deg360"]["Enums"]["result_status"]
          results_updated_at?: string | null
          source?: Database["deg360"]["Enums"]["period_source"]
          sprint_id?: string | null
          starts_at?: string
          status?: Database["deg360"]["Enums"]["period_status"]
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          team_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          team_id?: string | null
          user_id: string
        }
        Update: {
          team_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      question_bank: {
        Row: {
          body: string
          competency_id: string
          created_at: string
          created_by: string | null
          id: string
          is_framework: boolean
          options: NonNullable<Json>
          question_type: Database["deg360"]["Enums"]["question_type"]
        }
        ComputedFields: never
        Insert: {
          body: string
          competency_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_framework?: boolean
          options?: NonNullable<Json>
          question_type: Database["deg360"]["Enums"]["question_type"]
        }
        Update: {
          body?: string
          competency_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_framework?: boolean
          options?: NonNullable<Json>
          question_type?: Database["deg360"]["Enums"]["question_type"]
        }
        Relationships: [
          {
            foreignKeyName: "question_bank_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competencies"
            referencedColumns: ["id"]
          },
        ]
      }
      question_options: {
        Row: {
          id: string
          label: string
          next_question_id: string | null
          period_question_id: string
          position: number
          score: number | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          next_question_id?: string | null
          period_question_id: string
          position: number
          score?: number | null
        }
        Update: {
          id?: string
          label?: string
          next_question_id?: string | null
          period_question_id?: string
          position?: number
          score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "question_options_next_question_id_fkey"
            columns: ["next_question_id"]
            isOneToOne: false
            referencedRelation: "period_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_options_period_question_id_fkey"
            columns: ["period_question_id"]
            isOneToOne: false
            referencedRelation: "period_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      responses: {
        Row: {
          assignment_id: string
          created_at: string
          duration_ms: number
          id: string
          import_row_id: string | null
          option_id: string | null
          period_question_id: string
          score: number | null
          text_answer: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          created_at?: string
          duration_ms?: number
          id?: string
          import_row_id?: string | null
          option_id?: string | null
          period_question_id: string
          score?: number | null
          text_answer?: string | null
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          created_at?: string
          duration_ms?: number
          id?: string
          import_row_id?: string | null
          option_id?: string | null
          period_question_id?: string
          score?: number | null
          text_answer?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "responses_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "responses_import_row_id_fkey"
            columns: ["import_row_id"]
            isOneToOne: false
            referencedRelation: "import_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "responses_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "question_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "responses_period_question_id_fkey"
            columns: ["period_question_id"]
            isOneToOne: false
            referencedRelation: "period_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      score_levels: {
        Row: {
          id: string
          label: string
          max_score: number
          min_score: number
          period_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          max_score: number
          min_score: number
          period_id: string
        }
        Update: {
          id?: string
          label?: string
          max_score?: number
          min_score?: number
          period_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      team_results: {
        Row: {
          avg_score: number
          competency_id: string
          computed_at: string
          id: string
          others_avg: number | null
          period_id: string
          rater_count: number
          self_avg: number | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          avg_score: number
          competency_id: string
          computed_at?: string
          id?: string
          others_avg?: number | null
          period_id: string
          rater_count: number
          self_avg?: number | null
          team_id: string
        }
        Update: {
          avg_score?: number
          competency_id?: string
          computed_at?: string
          id?: string
          others_avg?: number | null
          period_id?: string
          rater_count?: number
          self_avg?: number | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_results_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_results_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_period_scores: {
        Args: { p_period_id: string }
        Returns: {
          competency_id: string
          participant_id: string
          ratee_team_id: string
          rater_key: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          score: number
        }[]
      }
      is_member_of_period: { Args: { p_period_id: string }; Returns: boolean }
      is_rater_in_period: { Args: { p_period_id: string }; Returns: boolean }
      period_is_open: { Args: { p_period_id: string }; Returns: boolean }
      period_is_published: { Args: { p_period_id: string }; Returns: boolean }
      submit_response: {
        Args: {
          p_assignment_id: string
          p_duration_ms: number
          p_option_id: string
          p_period_question_id: string
          p_text: string
        }
        Returns: undefined
      }
    }
    Enums: {
      assignment_status: "pending" | "completed"
      competency_type: "common" | "domain_specific"
      import_row_status:
        | "valid"
        | "invalid"
        | "unmatched"
        | "resolved"
        | "skipped"
      import_status: "uploaded" | "processing" | "done" | "failed"
      period_source: "system" | "baseline_inventory" | "peer_import"
      period_status: "draft" | "active" | "closed"
      question_type: "multiple_choice" | "open_ended" | "true_false" | "scale"
      rater_type: "self" | "teammate" | "mentor" | "program_team"
      result_status: "pending" | "approved" | "published"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  ortak: {
    Tables: {
      apps: {
        Row: {
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          id: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          ends_at: string | null
          id: number
          iteration_id: number | null
          kind: string
          sprint_id: number | null
          starts_at: string
          title: string
        }
        ComputedFields: never
        Insert: {
          ends_at?: string | null
          id?: never
          iteration_id?: number | null
          kind: string
          sprint_id?: number | null
          starts_at: string
          title: string
        }
        Update: {
          ends_at?: string | null
          id?: never
          iteration_id?: number | null
          kind?: string
          sprint_id?: number | null
          starts_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_iteration_id_fkey"
            columns: ["iteration_id"]
            isOneToOne: false
            referencedRelation: "iterations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_sprint_id_fkey"
            columns: ["sprint_id"]
            isOneToOne: false
            referencedRelation: "sprints"
            referencedColumns: ["id"]
          },
        ]
      }
      iterations: {
        Row: {
          ends_on: string
          id: number
          name: string
          starts_on: string
        }
        ComputedFields: never
        Insert: {
          ends_on: string
          id?: never
          name: string
          starts_on: string
        }
        Update: {
          ends_on?: string
          id?: never
          name?: string
          starts_on?: string
        }
        Relationships: []
      }
      permissions: {
        Row: {
          action: string
          app_id: string
          id: number
          resource: string
        }
        ComputedFields: never
        Insert: {
          action: string
          app_id: string
          id?: never
          resource: string
        }
        Update: {
          action?: string
          app_id?: string
          id?: never
          resource?: string
        }
        Relationships: [
          {
            foreignKeyName: "permissions_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: false
            referencedRelation: "apps"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_id: number
          role_id: number
        }
        ComputedFields: never
        Insert: {
          permission_id: number
          role_id: number
        }
        Update: {
          permission_id?: number
          role_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          app_id: string
          id: number
          key: string
          name: string
        }
        ComputedFields: never
        Insert: {
          app_id: string
          id?: never
          key: string
          name: string
        }
        Update: {
          app_id?: string
          id?: never
          key?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: false
            referencedRelation: "apps"
            referencedColumns: ["id"]
          },
        ]
      }
      sprints: {
        Row: {
          clickup_list_id: number | null
          ends_on: string
          id: number
          iteration_id: number
          name: string
          starts_on: string
        }
        ComputedFields: never
        Insert: {
          clickup_list_id?: number | null
          ends_on: string
          id?: never
          iteration_id: number
          name: string
          starts_on: string
        }
        Update: {
          clickup_list_id?: number | null
          ends_on?: string
          id?: never
          iteration_id?: number
          name?: string
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "sprints_iteration_id_fkey"
            columns: ["iteration_id"]
            isOneToOne: false
            referencedRelation: "iterations"
            referencedColumns: ["id"]
          },
        ]
      }
      squad_members: {
        Row: {
          joined_on: string
          left_on: string | null
          member_role: string
          squad_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_on?: string
          left_on?: string | null
          member_role: string
          squad_id: number
          user_id: string
        }
        Update: {
          joined_on?: string
          left_on?: string | null
          member_role?: string
          squad_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "squad_members_squad_id_fkey"
            columns: ["squad_id"]
            isOneToOne: false
            referencedRelation: "squads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "squad_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      squads: {
        Row: {
          app_id: string | null
          id: number
          key: string
          name: string
        }
        ComputedFields: never
        Insert: {
          app_id?: string | null
          id?: never
          key: string
          name: string
        }
        Update: {
          app_id?: string | null
          id?: never
          key?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "squads_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: true
            referencedRelation: "apps"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          expires_at: string | null
          granted_at: string
          granted_by: string | null
          role_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string | null
          granted_at?: string
          granted_by?: string | null
          role_id: number
          user_id: string
        }
        Update: {
          expires_at?: string | null
          granted_at?: string
          granted_by?: string | null
          role_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          id: string
          is_active: boolean
          name: string
          surname: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          id: string
          is_active?: boolean
          name: string
          surname: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name?: string
          surname?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_permission: {
        Args: { p_action: string; p_app: string; p_resource: string }
        Returns: boolean
      }
      is_mentor_of: { Args: { p_user: string }; Returns: boolean }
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
  deg360: {
    Enums: {
      assignment_status: ["pending", "completed"],
      competency_type: ["common", "domain_specific"],
      import_row_status: [
        "valid",
        "invalid",
        "unmatched",
        "resolved",
        "skipped",
      ],
      import_status: ["uploaded", "processing", "done", "failed"],
      period_source: ["system", "baseline_inventory", "peer_import"],
      period_status: ["draft", "active", "closed"],
      question_type: ["multiple_choice", "open_ended", "true_false", "scale"],
      rater_type: ["self", "teammate", "mentor", "program_team"],
      result_status: ["pending", "approved", "published"],
    },
  },
  ortak: {
    Enums: {},
  },
} as const
