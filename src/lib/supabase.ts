import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * Non-null when this build has no Supabase connection configured.
 * Surfaced in the UI instead of letting the client throw and blank the page.
 */
export const supabaseConfigError: string | null =
  !supabaseUrl || !supabaseAnonKey
    ? "This build has no Supabase connection yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Environment settings, then reload."
    : null;

export const supabase: SupabaseClient = createClient(
  supabaseUrl ?? "http://localhost:54321",
  supabaseAnonKey ?? "missing-anon-key",
  {
    auth: {
      // Preview runs live on ephemeral origins, so implicit flow + URL session
      // detection keeps confirmation links working without a fixed callback route.
      flowType: "implicit",
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  },
);
