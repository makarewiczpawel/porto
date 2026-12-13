import type { Context } from 'hono';

/**
 * Powiązania, zmienne i sekrety Workera. Typ bazowy `Cloudflare.Env` generuje
 * `npx wrangler types` z wrangler.jsonc (worker-configuration.d.ts) — po
 * zmianie konfiguracji trzeba go wygenerować ponownie. Tu dochodzą tylko
 * opcjonalne nastawy, których nie ma w konfiguracji, a które kod czyta
 * z wartością domyślną.
 */
export type Env = Cloudflare.Env &
  Partial<{
    ADMIN_IMPORT_KEY: string;
    TTS_VOICE_DEFAULT: string;
    TTS_MONTHLY_CHAR_LIMIT: string;
    AI_MAX_ITEMS_PER_SET: string;
    ACCESS_TOKEN_MINUTES: string;
    REFRESH_TOKEN_DAYS: string;
  }>;

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  timezone: string;
  created_at: string;
  last_login_at: string | null;
}

export interface SettingsRow {
  user_id: string;
  daily_goal: number;
  new_per_day: number;
  review_limit: number;
  desired_retention: number;
  enabled_modes: string;
  tts_voice: string;
  tts_speed: number;
  autoplay_audio: number;
  accent_strict: number;
  content_focus: string;
  catch_up_until: string | null;
  catch_up_from: number | null;
}

export interface CurrentUser extends UserRow {
  settings: SettingsRow;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { user: CurrentUser; ctx: ExecutionContext };
};
export type Ctx = Context<AppEnv>;

export const config = (env: Env) => ({
  accessMinutes: Number(env.ACCESS_TOKEN_MINUTES ?? 15),
  refreshDays: Number(env.REFRESH_TOKEN_DAYS ?? 30),
  inviteCode: env.INVITE_CODE ?? 'porto',
  corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  cookieDomain: (env.COOKIE_DOMAIN as string | undefined) ?? '',
  cookieSecure: (env.COOKIE_SECURE ?? 'false').toLowerCase() === 'true',
  cookieSameSite: (env.COOKIE_SAMESITE ?? 'lax').toLowerCase(),
  ttsVoiceDefault: env.TTS_VOICE_DEFAULT ?? 'pt-PT-Wavenet-A',
  ttsMonthlyCharLimit: Number(env.TTS_MONTHLY_CHAR_LIMIT ?? 150_000),
  aiModel: env.AI_MODEL ?? 'claude-opus-5',
  aiMonthlyBudgetUsd: Number(env.AI_MONTHLY_BUDGET_USD ?? 5),
  aiMaxItemsPerSet: Number(env.AI_MAX_ITEMS_PER_SET ?? 30),
});
