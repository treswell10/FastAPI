import { useState } from "react";
import { Blocks, CircleAlert, Loader2, LogOut, Plug } from "lucide-react";
import AuthScreen from "./components/AuthScreen";
import { useSession } from "./lib/auth";
import { supabase, supabaseConfigError } from "./lib/supabase";

export default function App() {
  const { session, loading } = useSession();
  const [signingOut, setSigningOut] = useState(false);

  if (supabaseConfigError) return <ConfigErrorScreen message={supabaseConfigError} />;
  if (loading) return <SessionSplash />;
  if (!session) return <AuthScreen />;

  const email = session.user.email ?? "your account";

  async function handleSignOut() {
    setSigningOut(true);
    await supabase.auth.signOut();
    setSigningOut(false);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-panel px-4">
        <div className="flex items-center gap-2">
          <Blocks className="size-4 text-primary" aria-hidden />
          <span className="font-heading text-sm font-semibold tracking-tight text-foreground">
            MCP Agent Studio
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span
            className="max-w-[40vw] truncate font-mono text-xs text-muted-foreground"
            title={email}
          >
            {email}
          </span>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors duration-150 ease-out hover:border-muted-foreground hover:text-foreground active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {signingOut ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <LogOut className="size-3.5" aria-hidden />
            )}
            Sign out
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="max-w-md text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl border border-border bg-panel-raised">
            <Plug className="size-5 text-accent" aria-hidden />
          </span>
          <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground">
            You&rsquo;re signed in
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            The studio shell lands next: register an MCP server, discover its{" "}
            <code className="font-mono text-xs text-foreground">tools/list</code>, then drag those
            tools onto an agent canvas.
          </p>
        </div>
      </main>
    </div>
  );
}

function SessionSplash() {
  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background"
      aria-busy="true"
    >
      <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
      <p role="status" className="text-sm text-muted-foreground">
        Checking your session…
      </p>
    </main>
  );
}

function ConfigErrorScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div
        role="alert"
        className="w-full max-w-md rounded-xl border border-destructive/40 bg-panel p-6"
      >
        <div className="flex items-start gap-3">
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          <div>
            <h1 className="font-heading text-sm font-semibold text-foreground">
              Supabase isn&rsquo;t connected
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{message}</p>
          </div>
        </div>
      </div>
    </main>
  );
}
