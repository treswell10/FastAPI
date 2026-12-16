import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseConfigError } from "./supabase";

export type AuthState = {
  session: Session | null;
  /** true until the persisted session has been read from storage */
  loading: boolean;
};

/**
 * Tracks the Supabase auth session for the whole app.
 * Stays in sync with sign-in, sign-out, token refresh and confirmation-link redirects.
 */
export function useSession(): AuthState {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!supabaseConfigError);

  useEffect(() => {
    if (supabaseConfigError) return;

    let cancelled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      if (cancelled) return;
      setSession(next);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  return { session, loading };
}

export async function signOut() {
  await supabase.auth.signOut();
}
