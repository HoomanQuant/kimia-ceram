import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** اگر آدرس و کلید Supabase هنگام بیلد تنظیم شده باشد، حالت آنلاین (حساب و داده مشترک) فعال است. */
export const cloudEnabled = Boolean(url && key);

export const sb: SupabaseClient | null = cloudEnabled
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "kimia-auth" } })
  : null;

/** Supabase ایمیل می‌خواهد؛ نام کاربری را به ایمیل داخلی تبدیل می‌کنیم. */
export const emailOf = (username: string) => `${username.trim().toLowerCase()}@kimiaceram.app`;
