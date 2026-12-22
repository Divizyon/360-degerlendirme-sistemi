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
    PostgrestVersion: "17.2"
  }
  deg360: {
    Tables: {
      access_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          grant_id: string | null
          id: string
          kind: string
          note: string | null
          requester_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          grant_id?: string | null
          id?: string
          kind?: string
          note?: string | null
          requester_id: string
          status?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          grant_id?: string | null
          id?: string
          kind?: string
          note?: string | null
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_requests_grant_id_fkey"
            columns: ["grant_id"]
            isOneToOne: false
            referencedRelation: "peer_review_grants"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          completed_at: string | null
          created_at: string
          first_opened_at: string | null
          id: string
          is_manual: boolean
          last_reminded_at: string | null
          period_id: string
          ratee_id: string
          ratee_team_id: number | null
          rater_id: string | null
          rater_team_id: number | null
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          removed_at: string | null
          removed_by: string | null
          status: Database["deg360"]["Enums"]["assignment_status"]
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          first_opened_at?: string | null
          id?: string
          is_manual?: boolean
          last_reminded_at?: string | null
          period_id: string
          ratee_id: string
          ratee_team_id?: number | null
          rater_id?: string | null
          rater_team_id?: number | null
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          removed_at?: string | null
          removed_by?: string | null
          status?: Database["deg360"]["Enums"]["assignment_status"]
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          first_opened_at?: string | null
          id?: string
          is_manual?: boolean
          last_reminded_at?: string | null
          period_id?: string
          ratee_id?: string
          ratee_team_id?: number | null
          rater_id?: string | null
          rater_team_id?: number | null
          rater_type?: Database["deg360"]["Enums"]["rater_type"]
          removed_at?: string | null
          removed_by?: string | null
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
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          new_value: Json | null
          old_value: Json | null
          period_id: string | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          period_id?: string | null
          reason?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          period_id?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "audit_log_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      auto_draft_runs: {
        Row: {
          created_at: string
          outcome: string
          period_id: string | null
          sprint_id: number
          team_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          outcome: string
          period_id?: string | null
          sprint_id: number
          team_id: number
        }
        Update: {
          created_at?: string
          outcome?: string
          period_id?: string | null
          sprint_id?: number
          team_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "auto_draft_runs_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_draft_runs_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "auto_draft_runs_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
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
      evaluation_drafts: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          iteration_id: number | null
          kind: string
          payload: NonNullable<Json>
          step: number
          title: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          iteration_id?: number | null
          kind: string
          payload?: NonNullable<Json>
          step?: number
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          iteration_id?: number | null
          kind?: string
          payload?: NonNullable<Json>
          step?: number
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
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
          file_hash: string | null
          file_name: string
          id: string
          iteration_id: number | null
          kind: Database["deg360"]["Enums"]["import_kind"]
          period_id: string | null
          row_count: number | null
          source: Database["deg360"]["Enums"]["period_source"] | null
          status: Database["deg360"]["Enums"]["import_status"]
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_hash?: string | null
          file_name: string
          id?: string
          iteration_id?: number | null
          kind: Database["deg360"]["Enums"]["import_kind"]
          period_id?: string | null
          row_count?: number | null
          source?: Database["deg360"]["Enums"]["period_source"] | null
          status?: Database["deg360"]["Enums"]["import_status"]
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_hash?: string | null
          file_name?: string
          id?: string
          iteration_id?: number | null
          kind?: Database["deg360"]["Enums"]["import_kind"]
          period_id?: string | null
          row_count?: number | null
          source?: Database["deg360"]["Enums"]["period_source"] | null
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
          {
            foreignKeyName: "imports_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "imports_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      inventory_question_sets: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          iteration_id: number
          locked_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          iteration_id: number
          locked_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          iteration_id?: number
          locked_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      inventory_set_questions: {
        Row: {
          allow_multiple: boolean
          body: string
          id: string
          is_scored: boolean
          options: NonNullable<Json>
          position: number
          question_type: Database["deg360"]["Enums"]["question_type"]
          section: string
          set_id: string
        }
        ComputedFields: never
        Insert: {
          allow_multiple?: boolean
          body: string
          id?: string
          is_scored?: boolean
          options?: NonNullable<Json>
          position: number
          question_type: Database["deg360"]["Enums"]["question_type"]
          section: string
          set_id: string
        }
        Update: {
          allow_multiple?: boolean
          body?: string
          id?: string
          is_scored?: boolean
          options?: NonNullable<Json>
          position?: number
          question_type?: Database["deg360"]["Enums"]["question_type"]
          section?: string
          set_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_set_questions_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "inventory_question_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      iteration_levels: {
        Row: {
          created_at: string
          id: string
          iteration_id: number
          label: string
          max_score: number
          min_score: number
          position: number
          scope: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          iteration_id: number
          label: string
          max_score: number
          min_score: number
          position: number
          scope?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          iteration_id?: number
          label?: string
          max_score?: number
          min_score?: number
          position?: number
          scope?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          kind: Database["deg360"]["Enums"]["notification_kind"]
          payload: Json | null
          period_id: string | null
          read_at: string | null
          remaining_count: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: Database["deg360"]["Enums"]["notification_kind"]
          payload?: Json | null
          period_id?: string | null
          read_at?: string | null
          remaining_count?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: Database["deg360"]["Enums"]["notification_kind"]
          payload?: Json | null
          period_id?: string | null
          read_at?: string | null
          remaining_count?: number | null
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
          {
            foreignKeyName: "notifications_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "notifications_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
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
          rater_id: string | null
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
          rater_id?: string | null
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
          rater_id?: string | null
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
            referencedRelation: "pizle_360_seviye_araligi_v1"
            referencedColumns: ["level_id"]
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
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      participant_technical_areas: {
        Row: {
          created_at: string
          entered_by: string | null
          participant_id: string
          period_id: string
          technical_area: string | null
          technical_score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entered_by?: string | null
          participant_id: string
          period_id: string
          technical_area?: string | null
          technical_score?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          entered_by?: string | null
          participant_id?: string
          period_id?: string
          technical_area?: string | null
          technical_score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "participant_technical_areas_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_technical_areas_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "participant_technical_areas_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      participant_type_scores: {
        Row: {
          computed_at: string
          evaluation_type: Database["deg360"]["Enums"]["evaluation_type"] | null
          id: string
          participant_id: string
          period_id: string
          score: number
          source_period_id: string | null
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          evaluation_type?:
            | Database["deg360"]["Enums"]["evaluation_type"]
            | null
          id?: string
          participant_id: string
          period_id: string
          score: number
          source_period_id?: string | null
        }
        Update: {
          computed_at?: string
          evaluation_type?:
            | Database["deg360"]["Enums"]["evaluation_type"]
            | null
          id?: string
          participant_id?: string
          period_id?: string
          score?: number
          source_period_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "participant_type_scores_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_type_scores_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "participant_type_scores_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "participant_type_scores_source_period_id_fkey"
            columns: ["source_period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_type_scores_source_period_id_fkey"
            columns: ["source_period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "participant_type_scores_source_period_id_fkey"
            columns: ["source_period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      peer_review_grants: {
        Row: {
          granted_at: string
          granted_by: string
          id: string
          revoked_at: string | null
          revoked_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by: string
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      period_milestones: {
        Row: {
          ends_on: string | null
          id: string
          period_id: string
          sort_order: number
          starts_on: string | null
          subtitle: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          ends_on?: string | null
          id?: string
          period_id: string
          sort_order: number
          starts_on?: string | null
          subtitle?: string | null
          title: string
        }
        Update: {
          ends_on?: string | null
          id?: string
          period_id?: string
          sort_order?: number
          starts_on?: string | null
          subtitle?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "period_milestones_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_milestones_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "period_milestones_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      period_participants: {
        Row: {
          added_at: string
          added_by: string | null
          id: string
          participant_id: string
          period_id: string
          removed_at: string | null
          removed_by: string | null
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          id?: string
          participant_id: string
          period_id: string
          removed_at?: string | null
          removed_by?: string | null
        }
        Update: {
          added_at?: string
          added_by?: string | null
          id?: string
          participant_id?: string
          period_id?: string
          removed_at?: string | null
          removed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "period_participants_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_participants_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "period_participants_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      period_questions: {
        Row: {
          allow_multiple: boolean
          bank_question_id: string | null
          body: string
          comment_kind: Database["deg360"]["Enums"]["comment_kind"] | null
          competency_id: string | null
          created_at: string
          default_next_question_id: string | null
          id: string
          inventory_question_id: string | null
          period_id: string
          position: number
          question_type: Database["deg360"]["Enums"]["question_type"]
          rater_types: Database["deg360"]["Enums"]["rater_type"][]
          section: string | null
          weight: number
        }
        ComputedFields: never
        Insert: {
          allow_multiple?: boolean
          bank_question_id?: string | null
          body: string
          comment_kind?: Database["deg360"]["Enums"]["comment_kind"] | null
          competency_id?: string | null
          created_at?: string
          default_next_question_id?: string | null
          id?: string
          inventory_question_id?: string | null
          period_id: string
          position: number
          question_type: Database["deg360"]["Enums"]["question_type"]
          rater_types: Database["deg360"]["Enums"]["rater_type"][]
          section?: string | null
          weight?: number
        }
        Update: {
          allow_multiple?: boolean
          bank_question_id?: string | null
          body?: string
          comment_kind?: Database["deg360"]["Enums"]["comment_kind"] | null
          competency_id?: string | null
          created_at?: string
          default_next_question_id?: string | null
          id?: string
          inventory_question_id?: string | null
          period_id?: string
          position?: number
          question_type?: Database["deg360"]["Enums"]["question_type"]
          rater_types?: Database["deg360"]["Enums"]["rater_type"][]
          section?: string | null
          weight?: number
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
            foreignKeyName: "period_questions_inventory_question_id_fkey"
            columns: ["inventory_question_id"]
            isOneToOne: false
            referencedRelation: "inventory_set_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_questions_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_questions_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "period_questions_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      period_results: {
        Row: {
          average_score: number | null
          computed_at: string
          period_id: string
          scored_count: number
          total_score: number | null
          unscored_count: number
        }
        ComputedFields: never
        Insert: {
          average_score?: number | null
          computed_at?: string
          period_id: string
          scored_count: number
          total_score?: number | null
          unscored_count: number
        }
        Update: {
          average_score?: number | null
          computed_at?: string
          period_id?: string
          scored_count?: number
          total_score?: number | null
          unscored_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "period_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "period_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      period_type_weights: {
        Row: {
          created_at: string
          evaluation_type: Database["deg360"]["Enums"]["evaluation_type"]
          id: string
          period_id: string
          source_period_id: string | null
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evaluation_type: Database["deg360"]["Enums"]["evaluation_type"]
          id?: string
          period_id: string
          source_period_id?: string | null
          updated_at?: string
          weight: number
        }
        Update: {
          created_at?: string
          evaluation_type?: Database["deg360"]["Enums"]["evaluation_type"]
          id?: string
          period_id?: string
          source_period_id?: string | null
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "period_type_weights_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_type_weights_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "period_type_weights_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "period_type_weights_source_period_id_fkey"
            columns: ["source_period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_type_weights_source_period_id_fkey"
            columns: ["source_period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "period_type_weights_source_period_id_fkey"
            columns: ["source_period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      periods: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assignment_rater_types: Database["deg360"]["Enums"]["rater_type"][]
          closed_at: string | null
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          iteration_id: number | null
          original_ends_at: string
          peer_count: number
          published_at: string | null
          result_status: Database["deg360"]["Enums"]["result_status"]
          results_updated_at: string | null
          round: number
          source: Database["deg360"]["Enums"]["period_source"]
          sprint_id: number | null
          started_at: string | null
          starts_at: string
          status: Database["deg360"]["Enums"]["period_status"]
          team_id: number | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assignment_rater_types?: Database["deg360"]["Enums"]["rater_type"][]
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          iteration_id?: number | null
          original_ends_at: string
          peer_count?: number
          published_at?: string | null
          result_status?: Database["deg360"]["Enums"]["result_status"]
          results_updated_at?: string | null
          round?: number
          source?: Database["deg360"]["Enums"]["period_source"]
          sprint_id?: number | null
          started_at?: string | null
          starts_at: string
          status?: Database["deg360"]["Enums"]["period_status"]
          team_id?: number | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assignment_rater_types?: Database["deg360"]["Enums"]["rater_type"][]
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          iteration_id?: number | null
          original_ends_at?: string
          peer_count?: number
          published_at?: string | null
          result_status?: Database["deg360"]["Enums"]["result_status"]
          results_updated_at?: string | null
          round?: number
          source?: Database["deg360"]["Enums"]["period_source"]
          sprint_id?: number | null
          started_at?: string | null
          starts_at?: string
          status?: Database["deg360"]["Enums"]["period_status"]
          team_id?: number | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pizle_settings: {
        Row: {
          id: boolean
          min_peer_raters: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          min_peer_raters?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          min_peer_raters?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          team_id: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          team_id?: number | null
          user_id: string
        }
        Update: {
          team_id?: number | null
          user_id?: string
        }
        Relationships: []
      }
      program_levels: {
        Row: {
          entered_at: string
          entered_by: string | null
          id: string
          level_id: string
          period_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          entered_at?: string
          entered_by?: string | null
          id?: string
          level_id: string
          period_id: string
          updated_at?: string
        }
        Update: {
          entered_at?: string
          entered_by?: string | null
          id?: string
          level_id?: string
          period_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_levels_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_seviye_araligi_v1"
            referencedColumns: ["level_id"]
          },
          {
            foreignKeyName: "program_levels_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "score_levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "program_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      question_bank: {
        Row: {
          archived_at: string | null
          body: string
          comment_kind: Database["deg360"]["Enums"]["comment_kind"] | null
          competency_id: string
          created_at: string
          created_by: string | null
          id: string
          is_framework: boolean
          options: NonNullable<Json>
          question_type: Database["deg360"]["Enums"]["question_type"]
          rater_types: Database["deg360"]["Enums"]["rater_type"][]
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          body: string
          comment_kind?: Database["deg360"]["Enums"]["comment_kind"] | null
          competency_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_framework?: boolean
          options?: NonNullable<Json>
          question_type: Database["deg360"]["Enums"]["question_type"]
          rater_types: Database["deg360"]["Enums"]["rater_type"][]
        }
        Update: {
          archived_at?: string | null
          body?: string
          comment_kind?: Database["deg360"]["Enums"]["comment_kind"] | null
          competency_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_framework?: boolean
          options?: NonNullable<Json>
          question_type?: Database["deg360"]["Enums"]["question_type"]
          rater_types?: Database["deg360"]["Enums"]["rater_type"][]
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
          description: string | null
          ends_form: boolean
          id: string
          label: string
          next_question_id: string | null
          period_question_id: string
          position: number
          score: number | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          ends_form?: boolean
          id?: string
          label: string
          next_question_id?: string | null
          period_question_id: string
          position: number
          score?: number | null
        }
        Update: {
          description?: string | null
          ends_form?: boolean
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
          cannot_evaluate: boolean
          created_at: string
          duration_ms: number
          id: string
          import_row_id: string | null
          option_id: string | null
          option_ids: string[] | null
          period_question_id: string
          score: number | null
          text_answer: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          cannot_evaluate?: boolean
          created_at?: string
          duration_ms?: number
          id?: string
          import_row_id?: string | null
          option_id?: string | null
          option_ids?: string[] | null
          period_question_id: string
          score?: number | null
          text_answer?: string | null
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          cannot_evaluate?: boolean
          created_at?: string
          duration_ms?: number
          id?: string
          import_row_id?: string | null
          option_id?: string | null
          option_ids?: string[] | null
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
      result_computations: {
        Row: {
          period_id: string
          started_at: string
          started_by: string | null
        }
        ComputedFields: never
        Insert: {
          period_id: string
          started_at?: string
          started_by?: string | null
        }
        Update: {
          period_id?: string
          started_at?: string
          started_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "result_computations_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "result_computations_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "result_computations_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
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
          rater_type: Database["deg360"]["Enums"]["rater_type"] | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          max_score: number
          min_score: number
          period_id: string
          rater_type?: Database["deg360"]["Enums"]["rater_type"] | null
        }
        Update: {
          id?: string
          label?: string
          max_score?: number
          min_score?: number
          period_id?: string
          rater_type?: Database["deg360"]["Enums"]["rater_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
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
          team_id: number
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
          team_id: number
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
          team_id?: number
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
            foreignKeyName: "team_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "team_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string
          notify_access: boolean
          notify_period: boolean
          notify_reminder: boolean
          notify_results: boolean
          theme: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          notify_access?: boolean
          notify_period?: boolean
          notify_reminder?: boolean
          notify_results?: boolean
          theme?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          notify_access?: boolean
          notify_period?: boolean
          notify_reminder?: boolean
          notify_results?: boolean
          theme?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      pizle_360_agirlik_v1: {
        Row: {
          calculation_method: string | null
          calculation_method_note: string | null
          evaluation_type: string | null
          period_id: string | null
          period_source: Database["deg360"]["Enums"]["period_source"] | null
          period_weight_total: number | null
          result_status: Database["deg360"]["Enums"]["result_status"] | null
          score_scale_max: number | null
          score_scale_min: number | null
          source_updated_at: string | null
          weight: number | null
          weight_status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      pizle_360_donem_v1: {
        Row: {
          period_id: string | null
          period_source: Database["deg360"]["Enums"]["period_source"] | null
          published_at: string | null
          result_status: Database["deg360"]["Enums"]["result_status"] | null
          scored_count: number | null
          source_updated_at: string | null
          sprint_average_score: number | null
          sprint_ends_on: string | null
          sprint_id: number | null
          sprint_starts_on: string | null
          sprint_total_score: number | null
          team_id: number | null
          team_key: string | null
          team_name: string | null
          unscored_count: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      pizle_360_envanter_bolum_farki_v1: {
        Row: {
          baseline_period_id: string | null
          baseline_result_status:
            | Database["deg360"]["Enums"]["result_status"]
            | null
          baseline_score: number | null
          compared_question_count: number | null
          end_period_id: string | null
          end_result_status: Database["deg360"]["Enums"]["result_status"] | null
          end_score: number | null
          inventory_gap: number | null
          iteration_id: number | null
          participant_id: string | null
          section: string | null
          section_position: number | null
          source_updated_at: string | null
          sprint_id: number | null
          team_id: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      pizle_360_envanter_cevap_degisimi_v1: {
        Row: {
          allow_multiple: boolean | null
          baseline_answers: string[] | null
          baseline_period_id: string | null
          baseline_result_status:
            | Database["deg360"]["Enums"]["result_status"]
            | null
          end_answers: string[] | null
          end_period_id: string | null
          end_result_status: Database["deg360"]["Enums"]["result_status"] | null
          inventory_question_id: string | null
          is_changed: boolean | null
          iteration_id: number | null
          participant_id: string | null
          position: number | null
          question_text: string | null
          question_type: Database["deg360"]["Enums"]["question_type"] | null
          section: string | null
          source_updated_at: string | null
          sprint_id: number | null
          team_id: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      pizle_360_envanter_farki_v1: {
        Row: {
          baseline_period_id: string | null
          baseline_result_status:
            | Database["deg360"]["Enums"]["result_status"]
            | null
          baseline_score: number | null
          competency_id: string | null
          end_period_id: string | null
          end_result_status: Database["deg360"]["Enums"]["result_status"] | null
          end_score: number | null
          inventory_gap: number | null
          iteration_id: number | null
          participant_id: string | null
          source_updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "participant_results_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competencies"
            referencedColumns: ["id"]
          },
        ]
      }
      pizle_360_iliski_v1: {
        Row: {
          average_score: number | null
          competency_scores: Json | null
          completed_at: string | null
          period_id: string | null
          period_source: Database["deg360"]["Enums"]["period_source"] | null
          ratee_id: string | null
          rater_id: string | null
          rater_type: Database["deg360"]["Enums"]["rater_type"] | null
          result_status: Database["deg360"]["Enums"]["result_status"] | null
          source_updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      pizle_360_metin_v1: {
        Row: {
          competency_id: string | null
          peer_hidden: boolean | null
          period_id: string | null
          period_question_id: string | null
          period_source: Database["deg360"]["Enums"]["period_source"] | null
          question_body: string | null
          ratee_id: string | null
          rater_id: string | null
          rater_type: Database["deg360"]["Enums"]["rater_type"] | null
          source_updated_at: string | null
          text_answer: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "assignments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "period_questions_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competencies"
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
      pizle_360_oz_farki_v1: {
        Row: {
          comparison_score: number | null
          competency_id: string | null
          mentor_score: number | null
          participant_id: string | null
          peer_hidden: boolean | null
          peer_rater_count: number | null
          peer_score: number | null
          period_id: string | null
          period_source: Database["deg360"]["Enums"]["period_source"] | null
          self_gap: number | null
          self_gap_label: string | null
          self_score: number | null
          source_updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "participant_results_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      pizle_360_program_seviye_v1: {
        Row: {
          entered_at: string | null
          entered_by: string | null
          level_label: string | null
          level_rank: number | null
          period_id: string | null
          source_updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "program_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "program_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      pizle_360_seviye_araligi_v1: {
        Row: {
          level_id: string | null
          level_label: string | null
          level_list_key: string | null
          level_rank: number | null
          max_score: number | null
          min_score: number | null
          period_id: string | null
          rater_type: Database["deg360"]["Enums"]["rater_type"] | null
          result_status: Database["deg360"]["Enums"]["result_status"] | null
          source_updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      pizle_360_seviye_v1: {
        Row: {
          level_label: string | null
          level_rank: number | null
          period_id: string | null
          rater_type: Database["deg360"]["Enums"]["rater_type"] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "score_levels_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      pizle_360_tur_v1: {
        Row: {
          competency_id: string | null
          level_label: string | null
          level_rank: number | null
          participant_id: string | null
          period_id: string | null
          rater_type: Database["deg360"]["Enums"]["rater_type"] | null
          score: number | null
          source_updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "participant_results_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_agirlik_v1"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "participant_results_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "pizle_360_donem_v1"
            referencedColumns: ["period_id"]
          },
        ]
      }
      pizle_360_v1: {
        Row: {
          baseline_gap: number | null
          baseline_inventory_score: number | null
          baseline_source_period_id: string | null
          competency_definition_key: string | null
          competency_id: string | null
          competency_name: string | null
          competency_score: number | null
          competency_type: Database["deg360"]["Enums"]["competency_type"] | null
          completion_rate: number | null
          end_inventory_score: number | null
          indicator: string | null
          level_label: string | null
          level_rank: number | null
          mentor_score: number | null
          overall_score: number | null
          participant_id: string | null
          period_ends_at: string | null
          period_id: string | null
          period_source: Database["deg360"]["Enums"]["period_source"] | null
          period_title: string | null
          program_team_score: number | null
          published_at: string | null
          rater_role: string | null
          result_status: Database["deg360"]["Enums"]["result_status"] | null
          self_score: number | null
          source_updated_at: string | null
          sprint_ends_on: string | null
          sprint_id: number | null
          sprint_starts_on: string | null
          team_competency_score: number | null
          team_id: number | null
          team_key: string | null
          team_name: string | null
          teammate_score: number | null
          technical_area: string | null
          technical_score: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      add_period_participant: {
        Args: { p_participant_id: string; p_period_id: string }
        Returns: string
      }
      append_inventory_questions: {
        Args: { p_iteration_id: number; p_questions: Json }
        Returns: number
      }
      auto_close_periods: { Args: { p_now?: string }; Returns: number }
      auto_draft_period_dates: {
        Args: { p_sprint_ends_on: string }
        Returns: Record<string, unknown>
      }
      cancel_access_request: { Args: { p_id: string }; Returns: undefined }
      clean_inventory_questions: { Args: { p_questions: Json }; Returns: Json }
      close_period: { Args: { p_period_id: string }; Returns: undefined }
      close_period_now: {
        Args: { p_now?: string; p_period_id: string }
        Returns: boolean
      }
      copy_inventory_questions: {
        Args: { p_period_id: string }
        Returns: undefined
      }
      correct_imported_response: {
        Args: {
          p_option_id: string
          p_option_ids?: string[]
          p_reason: string
          p_response_id: string
          p_text: string
        }
        Returns: undefined
      }
      count_my_unread_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      create_auto_draft_periods: { Args: { p_today?: string }; Returns: number }
      decide_access_request: {
        Args: { p_approve: boolean; p_id: string; p_note?: string }
        Returns: undefined
      }
      finish_result_computation: {
        Args: { p_period_id: string }
        Returns: undefined
      }
      get_imported_responses: {
        Args: { p_import_id: string }
        Returns: {
          assignment_id: string
          import_row_id: string
          last_corrected_at: string
          option_id: string
          option_ids: string[]
          period_question_id: string
          question_body: string
          question_position: number
          question_type: Database["deg360"]["Enums"]["question_type"]
          ratee_id: string
          ratee_name: string
          rater_id: string
          rater_name: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          response_id: string
          row_number: number
          score: number
          text_answer: string
        }[]
      }
      get_inventory_answer_changes: {
        Args: { p_participant_id?: string }
        Returns: {
          allow_multiple: boolean
          baseline_answers: string[]
          baseline_period_id: string
          end_answers: string[]
          end_period_id: string
          inventory_question_id: string
          is_changed: boolean
          iteration_id: number
          participant_id: string
          position: number
          question_text: string
          question_type: Database["deg360"]["Enums"]["question_type"]
          section: string
          source_updated_at: string
          team_id: number
        }[]
      }
      get_inventory_section_progress: {
        Args: { p_participant_id?: string }
        Returns: {
          baseline_period_id: string
          baseline_score: number
          compared_question_count: number
          end_period_id: string
          end_score: number
          inventory_gap: number
          iteration_id: number
          participant_id: string
          section: string
          section_position: number
          source_updated_at: string
          team_id: number
        }[]
      }
      get_mentor_member_results: {
        Args: { p_participant_id: string; p_period_id: string }
        Returns: {
          avg_score: number
          competency_id: string
          hidden_by_threshold: boolean
          rater_count: number
          rater_type: Database["deg360"]["Enums"]["rater_type"]
        }[]
      }
      get_mentor_member_scores: {
        Args: { p_participant_id: string; p_period_id: string }
        Returns: {
          evaluation_type: Database["deg360"]["Enums"]["evaluation_type"]
          hidden: boolean
          score: number
        }[]
      }
      get_mentor_members: {
        Args: Record<PropertyKey, never>
        Returns: {
          participant_id: string
          period_id: string
          published_at: string
          sprint_id: number
          team_id: number
        }[]
      }
      get_mentor_period_weights: {
        Args: { p_period_id: string }
        Returns: {
          evaluation_type: Database["deg360"]["Enums"]["evaluation_type"]
          weight: number
        }[]
      }
      get_mentor_team_periods: {
        Args: Record<PropertyKey, never>
        Returns: {
          period_id: string
          published_at: string
          sprint_id: number
          team_id: number
        }[]
      }
      get_mentor_team_scores: {
        Args: { p_period_id: string }
        Returns: {
          competency_id: string
          participant_count: number
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          score: number
        }[]
      }
      get_my_baseline_competency_scores: {
        Args: { p_period_id?: string }
        Returns: {
          avg_score: number
          competency_id: string
          period_id: string
        }[]
      }
      get_my_baseline_scores: {
        Args: { p_period_id?: string }
        Returns: {
          period_id: string
          score: number
          source_period_id: string
        }[]
      }
      get_my_comments: {
        Args: { p_period_id: string }
        Returns: {
          competency_id: string
          rater_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          texts: string[]
        }[]
      }
      get_my_comments_v2: {
        Args: { p_period_id: string }
        Returns: {
          comment_kind: string
          competency_id: string
          rater_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          texts: string[]
        }[]
      }
      get_my_comments_v3: {
        Args: { p_period_id: string }
        Returns: {
          comment_kind: string
          competency_id: string
          competency_name: string
          rater_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          texts: string[]
        }[]
      }
      get_my_feedback_comments: {
        Args: { p_period_id: string }
        Returns: {
          text_answer: string
        }[]
      }
      get_my_feedback_comments_v2: {
        Args: { p_period_id: string }
        Returns: {
          comment_kind: string
          text_answer: string
        }[]
      }
      get_my_feedback_comments_v3: {
        Args: { p_period_id: string }
        Returns: {
          comment_kind: string
          competency_id: string
          competency_name: string
          text_answer: string
        }[]
      }
      get_my_feedback_periods: {
        Args: Record<PropertyKey, never>
        Returns: {
          period_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
        }[]
      }
      get_my_feedback_scores: {
        Args: { p_period_id: string }
        Returns: {
          avg_score: number
          competency_id: string
        }[]
      }
      get_my_feedback_summary: {
        Args: { p_period_id: string }
        Returns: {
          has_feedback: boolean
          rater_type: Database["deg360"]["Enums"]["rater_type"]
        }[]
      }
      get_my_mentor_evaluator_count: {
        Args: { p_period_id: string }
        Returns: number
      }
      get_my_period_weights: {
        Args: { p_period_id: string }
        Returns: {
          evaluation_type: Database["deg360"]["Enums"]["evaluation_type"]
          weight: number
        }[]
      }
      get_my_preferences: {
        Args: Record<PropertyKey, never>
        Returns: {
          notify_access: boolean
          notify_period: boolean
          notify_reminder: boolean
          notify_results: boolean
          theme: string
        }[]
      }
      get_my_question_scores: {
        Args: { p_period_id: string }
        Returns: {
          avg_score: number
          competency_id: string
          hidden: boolean
          period_question_id: string
          position: number
          question_text: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
        }[]
      }
      get_my_responses: {
        Args: { p_assignment_id: string }
        Returns: {
          cannot_evaluate: boolean
          duration_ms: number
          option_id: string
          period_question_id: string
          text_answer: string
        }[]
      }
      get_my_results: {
        Args: { p_period_id?: string }
        Returns: {
          avg_score: number
          competency_id: string
          hidden_by_threshold: boolean
          period_id: string
          rater_count: number
          rater_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
        }[]
      }
      get_my_scores: {
        Args: { p_period_id: string }
        Returns: {
          evaluation_type: Database["deg360"]["Enums"]["evaluation_type"]
          hidden: boolean
          score: number
        }[]
      }
      get_my_self_gap_weights: {
        Args: { p_period_id: string }
        Returns: {
          evaluation_type: Database["deg360"]["Enums"]["evaluation_type"]
          weight: number
        }[]
      }
      get_peer_review_records: {
        Args: { p_period_id: string }
        Returns: {
          assignment_id: string
          cannot_evaluate: boolean
          competency_id: string
          completed_at: string
          option_id: string
          period_question_id: string
          question_position: number
          ratee_id: string
          ratee_team_id: number
          rater_id: string
          score: number
          text_answer: string
        }[]
      }
      get_period_comments: {
        Args: { p_period_id: string }
        Returns: {
          competency_id: string
          participant_id: string
          rater_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          texts: string[]
        }[]
      }
      get_period_comments_v2: {
        Args: { p_period_id: string }
        Returns: {
          comment_kind: string
          competency_id: string
          participant_id: string
          rater_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          texts: string[]
        }[]
      }
      get_period_comments_v3: {
        Args: { p_period_id: string }
        Returns: {
          comment_kind: string
          competency_id: string
          competency_name: string
          participant_id: string
          rater_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          texts: string[]
        }[]
      }
      get_period_scores: {
        Args: { p_period_id: string }
        Returns: {
          competency_id: string
          participant_id: string
          period_question_id: string
          ratee_team_id: number
          rater_id: string
          rater_key: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          score: number
        }[]
      }
      get_ratee_responses: {
        Args: { p_period_id: string; p_ratee_id: string }
        Returns: {
          cannot_evaluate: boolean
          competency_id: string
          duration_ms: number
          form_duration_ms: number
          form_no: number
          option_id: string
          option_ids: string[]
          period_question_id: string
          question_position: number
          rater_type: Database["deg360"]["Enums"]["rater_type"]
          round: number
          score: number
          text_answer: string
        }[]
      }
      get_team_participation: {
        Args: { p_period_id?: string }
        Returns: {
          assigned_count: number
          completed_count: number
          participation_rate: number
          period_id: string
          team_id: number
        }[]
      }
      grant_peer_review: { Args: { p_user_id: string }; Returns: string }
      has_peer_review_access: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      import_responses: {
        Args: { p_overwrite?: boolean; p_rows: Json }
        Returns: Json
      }
      insert_assignments: {
        Args: { p_period_id: string; p_rows: Json }
        Returns: number
      }
      insert_inventory_questions: {
        Args: {
          p_period_id: string
          p_question_ids: string[]
          p_set_id: string
        }
        Returns: undefined
      }
      inventory_answer_pairs: {
        Args: { p_participant_id: string; p_period_ids: string[] }
        Returns: {
          allow_multiple: boolean
          baseline_answers: string[]
          baseline_period_id: string
          baseline_score: number
          end_answers: string[]
          end_period_id: string
          end_score: number
          inventory_question_id: string
          is_scored: boolean
          iteration_id: number
          participant_id: string
          position: number
          question_text: string
          question_type: Database["deg360"]["Enums"]["question_type"]
          section: string
          source_updated_at: string
          team_id: number
        }[]
      }
      inventory_change_rows: {
        Args: { p_participant_id: string; p_period_ids: string[] }
        Returns: {
          allow_multiple: boolean
          baseline_answers: string[]
          baseline_period_id: string
          end_answers: string[]
          end_period_id: string
          inventory_question_id: string
          is_changed: boolean
          iteration_id: number
          participant_id: string
          position: number
          question_text: string
          question_type: Database["deg360"]["Enums"]["question_type"]
          section: string
          source_updated_at: string
          team_id: number
        }[]
      }
      inventory_section_rows: {
        Args: { p_participant_id: string; p_period_ids: string[] }
        Returns: {
          baseline_period_id: string
          baseline_score: number
          compared_question_count: number
          end_period_id: string
          end_score: number
          inventory_gap: number
          iteration_id: number
          participant_id: string
          section: string
          section_position: number
          source_updated_at: string
          team_id: number
        }[]
      }
      is_member_of_period: { Args: { p_period_id: string }; Returns: boolean }
      is_period_mentor: { Args: { p_period_id: string }; Returns: boolean }
      is_program_team: { Args: { p_user_id: string }; Returns: boolean }
      is_rater_in_period: { Args: { p_period_id: string }; Returns: boolean }
      list_access_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          decided_at: string
          decided_by_name: string
          decision_note: string
          id: string
          kind: string
          note: string
          requester_id: string
          requester_name: string
          status: string
        }[]
      }
      list_my_notifications: {
        Args: { p_limit?: number; p_only_unread?: boolean }
        Returns: {
          created_at: string
          id: string
          kind: Database["deg360"]["Enums"]["notification_kind"]
          payload: Json
          period_id: string
          period_title: string
          read_at: string
          remaining_count: number
        }[]
      }
      list_peer_review_history: {
        Args: Record<PropertyKey, never>
        Returns: {
          grant_id: string
          granted_at: string
          granted_by_name: string
          revoke_reason: string
          revoked_at: string
          revoked_by_name: string
          user_id: string
          user_name: string
        }[]
      }
      lock_period_scope: { Args: { p_period_id: string }; Returns: undefined }
      log_access_denied: {
        Args: { p_detail?: Json; p_resource: string }
        Returns: undefined
      }
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mark_notification_read: { Args: { p_id: string }; Returns: boolean }
      my_feedback_assignments: {
        Args: { p_period_id: string }
        Returns: {
          assignment_id: string
          rater_type: Database["deg360"]["Enums"]["rater_type"]
        }[]
      }
      my_mentored_period_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      next_period_round: {
        Args: {
          p_source: Database["deg360"]["Enums"]["period_source"]
          p_sprint_id: number
          p_team_id: number
        }
        Returns: number
      }
      normalize_option_ids: {
        Args: { p_option_ids: string[]; p_question_id: string }
        Returns: string[]
      }
      notification_allowed: {
        Args: {
          p_kind: Database["deg360"]["Enums"]["notification_kind"]
          p_user_id: string
        }
        Returns: boolean
      }
      notify: {
        Args: {
          p_kind: Database["deg360"]["Enums"]["notification_kind"]
          p_payload?: Json
          p_period_id?: string
          p_user_id: string
        }
        Returns: string
      }
      notify_access_decided: {
        Args: {
          p_approved: boolean
          p_request_id: string
          p_requester_id: string
        }
        Returns: string
      }
      notify_access_requested: {
        Args: {
          p_recipient_ids: string[]
          p_request_id: string
          p_requester_id: string
        }
        Returns: number
      }
      open_assignment: { Args: { p_assignment_id: string }; Returns: undefined }
      period_has_inventory_questions: {
        Args: { p_period_id: string }
        Returns: boolean
      }
      period_is_open: { Args: { p_period_id: string }; Returns: boolean }
      period_is_published: { Args: { p_period_id: string }; Returns: boolean }
      pizle_min_peer_raters: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      populate_period_scope: {
        Args: { p_period_id: string; p_reason?: string }
        Returns: number
      }
      remove_period_participant: {
        Args: {
          p_participant_id: string
          p_period_id: string
          p_reason?: string
        }
        Returns: undefined
      }
      reopen_assignment: {
        Args: { p_assignment_id: string; p_reason: string }
        Returns: undefined
      }
      request_access: {
        Args: { p_kind?: string; p_note?: string }
        Returns: string
      }
      resync_sprint_end_inventories: {
        Args: { p_sprint_id: number }
        Returns: undefined
      }
      revoke_peer_review: {
        Args: { p_reason?: string; p_user_id: string }
        Returns: undefined
      }
      save_inventory_question_set: {
        Args: { p_iteration_id: number; p_questions: Json }
        Returns: string
      }
      save_iteration_levels: {
        Args: {
          p_expected_updated_at?: string
          p_iteration_id: number
          p_levels: Json
          p_scope?: string
        }
        Returns: {
          created_at: string
          id: string
          iteration_id: number
          label: string
          max_score: number
          min_score: number
          position: number
          scope: string
          updated_at: string
          updated_by: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "iteration_levels"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      save_score_levels: {
        Args: {
          p_period_id: string
          p_to_delete: string[]
          p_to_insert: Json
          p_to_update: Json
        }
        Returns: undefined
      }
      search_global: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          id: string
          kind: string
          subtitle: string
          title: string
        }[]
      }
      send_auto_reminders: { Args: { p_now?: string }; Returns: number }
      set_inventory_period_questions: {
        Args: { p_period_id: string; p_question_ids: string[] }
        Returns: number
      }
      set_my_preferences: {
        Args: {
          p_notify_access?: boolean
          p_notify_period?: boolean
          p_notify_reminder?: boolean
          p_notify_results?: boolean
          p_theme?: string
        }
        Returns: {
          notify_access: boolean
          notify_period: boolean
          notify_reminder: boolean
          notify_results: boolean
          theme: string
        }[]
      }
      sprint_baseline_question_ids: {
        Args: { p_sprint_id: number; p_team_id: number }
        Returns: string[]
      }
      start_result_computation: {
        Args: { p_period_id: string; p_stale_after?: string }
        Returns: boolean
      }
      submit_assignment: {
        Args: { p_assignment_id: string }
        Returns: undefined
      }
      submit_response: {
        Args: {
          p_assignment_id: string
          p_cannot_evaluate?: boolean
          p_duration_ms: number
          p_option_id: string
          p_period_question_id: string
          p_text: string
        }
        Returns: undefined
      }
      visible_inventory_period_ids: {
        Args: { p_participant_id: string; p_resource: string }
        Returns: string[]
      }
    }
    Enums: {
      assignment_status: "pending" | "draft" | "completed" | "not_completed"
      comment_kind: "strength" | "improvement"
      competency_type: "common" | "domain_specific"
      evaluation_type:
        | "self"
        | "teammate"
        | "mentor"
        | "baseline_inventory"
        | "end_inventory"
        | "technical"
      import_kind:
        | "questions"
        | "baseline_inventory"
        | "peer_import"
        | "end_inventory"
        | "inventory_questions"
      import_row_status:
        | "valid"
        | "invalid"
        | "unmatched"
        | "resolved"
        | "skipped"
      import_status: "uploaded" | "processing" | "done" | "failed"
      notification_kind:
        | "reminder"
        | "period_created"
        | "period_started"
        | "period_extended"
        | "period_closed"
        | "results_published"
        | "access_requested"
        | "access_decided"
      period_source:
        | "system"
        | "baseline_inventory"
        | "peer_import"
        | "end_inventory"
      period_status: "draft" | "active" | "closed"
      question_type: "multiple_choice" | "open_ended" | "true_false" | "scale"
      rater_type:
        | "self"
        | "teammate"
        | "mentor"
        | "program_team"
        | "member_to_mentor"
        | "member_to_program_team"
        | "progress_survey"
        | "lead"
        | "member_to_lead"
        | "technical_lead"
        | "member_to_technical_lead"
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
          is_active_changed_at: string | null
          name: string
          squad_role: string | null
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
          is_active_changed_at?: string | null
          name: string
          squad_role?: string | null
          surname: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          is_active_changed_at?: string | null
          name?: string
          squad_role?: string | null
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
      can_delete_avatar: { Args: { p_name: string }; Returns: boolean }
      can_upload_avatar: { Args: { p_name: string }; Returns: boolean }
      current_user_is_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      has_permission: {
        Args: { p_action: string; p_app: string; p_resource: string }
        Returns: boolean
      }
      is_mentor_of: { Args: { p_user: string }; Returns: boolean }
      set_user_active: {
        Args: { p_active: boolean; p_user_id: string }
        Returns: {
          is_active: boolean
          is_active_changed_at: string
        }[]
      }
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
      assignment_status: ["pending", "draft", "completed", "not_completed"],
      comment_kind: ["strength", "improvement"],
      competency_type: ["common", "domain_specific"],
      evaluation_type: [
        "self",
        "teammate",
        "mentor",
        "baseline_inventory",
        "end_inventory",
        "technical",
      ],
      import_kind: [
        "questions",
        "baseline_inventory",
        "peer_import",
        "end_inventory",
        "inventory_questions",
      ],
      import_row_status: [
        "valid",
        "invalid",
        "unmatched",
        "resolved",
        "skipped",
      ],
      import_status: ["uploaded", "processing", "done", "failed"],
      notification_kind: [
        "reminder",
        "period_created",
        "period_started",
        "period_extended",
        "period_closed",
        "results_published",
        "access_requested",
        "access_decided",
      ],
      period_source: [
        "system",
        "baseline_inventory",
        "peer_import",
        "end_inventory",
      ],
      period_status: ["draft", "active", "closed"],
      question_type: ["multiple_choice", "open_ended", "true_false", "scale"],
      rater_type: [
        "self",
        "teammate",
        "mentor",
        "program_team",
        "member_to_mentor",
        "member_to_program_team",
        "progress_survey",
        "lead",
        "member_to_lead",
        "technical_lead",
        "member_to_technical_lead",
      ],
      result_status: ["pending", "approved", "published"],
    },
  },
  ortak: {
    Enums: {},
  },
} as const
