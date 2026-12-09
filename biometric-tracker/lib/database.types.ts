export type OuraTokenRow = {
  id: number;
  access_token: string;
  refresh_token: string;
  expires_at: string;
  updated_at: string;
};

export type DailyLogRow = {
  log_date: string;
  sleep_score: number | null;
  readiness_score: number | null;
  total_sleep_minutes: number | null;
  deep_sleep_minutes: number | null;
  rem_sleep_minutes: number | null;
  avg_overnight_hrv: number | null;
  lowest_resting_hr: number | null;
  temp_deviation: number | null;
  steps: number | null;
  active_calories: number | null;
  raw_payload: Record<string, unknown> | null;
  synced_at: string;
};

export type Database = {
  public: {
    Tables: {
      oura_tokens: {
        Row: OuraTokenRow;
        Insert: {
          id?: number;
          access_token: string;
          refresh_token: string;
          expires_at: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          access_token?: string;
          refresh_token?: string;
          expires_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_logs: {
        Row: DailyLogRow;
        Insert: {
          log_date: string;
          sleep_score?: number | null;
          readiness_score?: number | null;
          total_sleep_minutes?: number | null;
          deep_sleep_minutes?: number | null;
          rem_sleep_minutes?: number | null;
          avg_overnight_hrv?: number | null;
          lowest_resting_hr?: number | null;
          temp_deviation?: number | null;
          steps?: number | null;
          active_calories?: number | null;
          raw_payload?: Record<string, unknown> | null;
          synced_at?: string;
        };
        Update: {
          log_date?: string;
          sleep_score?: number | null;
          readiness_score?: number | null;
          total_sleep_minutes?: number | null;
          deep_sleep_minutes?: number | null;
          rem_sleep_minutes?: number | null;
          avg_overnight_hrv?: number | null;
          lowest_resting_hr?: number | null;
          temp_deviation?: number | null;
          steps?: number | null;
          active_calories?: number | null;
          raw_payload?: Record<string, unknown> | null;
          synced_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
