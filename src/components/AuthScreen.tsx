import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowRight,
  Blocks,
  CircleAlert,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "../lib/supabase";

type Mode = "signin" | "signup";

const MODES: { id: Mode; label: string }[] = [
  { id: "signin", label: "Sign in" },
  { id: "signup", label: "Create account" },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials"))
    return "That email and password don't match. Check both and try again.";
  if (m.includes("email not confirmed"))
    return "Your email isn't confirmed yet — open the link we sent you, then sign in.";
  if (m.includes("already registered") || m.includes("already exists"))
    return "There's already an account for that email. Switch to Sign in.";
  if (m.includes("password should be at least"))
    return "Passwords need at least 6 characters.";
  if (m.includes("unable to validate email") || m.includes("invalid email"))
    return "That email address doesn't look valid. Double-check it and try again.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Too many attempts in a row. Wait a minute, then try again.";
  if (
    m.includes("failed to fetch") ||
    m.includes("networkerror") ||
    m.includes("load failed")
  )
    return "We couldn't reach the auth service. Check your connection and try again.";
  return "Something went wrong on our side — try again in a moment.";
}

const INPUT_CLASS =
  "h-10 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/60 transition-colors duration-150 ease-out hover:border-muted-foreground focus:border-primary focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive";

export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Record<Mode, HTMLButtonElement | null>>({
    signin: null,
    signup: null,
  });

  const baseId = useId();
  const emailId = `${baseId}-email`;
  const emailErrorId = `${baseId}-email-error`;
  const passwordId = `${baseId}-password`;
  const passwordErrorId = `${baseId}-password-error`;
  const passwordHintId = `${baseId}-password-hint`;
  const panelId = `${baseId}-panel`;

  function switchMode(next: Mode, focusTab = false) {
    if (next === mode) return;
    setMode(next);
    setFieldErrors({});
    setFormError(null);
    setNotice(null);
    if (focusTab) tabRefs.current[next]?.focus();
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    switchMode(mode === "signin" ? "signup" : "signin", true);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const trimmedEmail = email.trim();
    const nextErrors: { email?: string; password?: string } = {};

    if (!trimmedEmail) nextErrors.email = "Enter your email address.";
    else if (!EMAIL_PATTERN.test(trimmedEmail))
      nextErrors.email =
        "That doesn't look like an email address — check for typos.";
    if (!password) nextErrors.password = "Enter your password.";
    else if (mode === "signup" && password.length < 6)
      nextErrors.password = "Use at least 6 characters.";

    setFieldErrors(nextErrors);
    setFormError(null);
    setNotice(null);

    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }
    if (nextErrors.password) {
      passwordRef.current?.focus();
      return;
    }

    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) setFormError(friendlyAuthError(error.message));
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) {
          setFormError(friendlyAuthError(error.message));
        } else if (data.session) {
          // Email confirmation is off — the session listener flips the gate.
        } else if (data.user && data.user.identities?.length === 0) {
          setFormError(
            "That email already has an account. Switch to Sign in instead.",
          );
        } else {
          setNotice(
            `Almost there — we sent a confirmation link to ${trimmedEmail}. Open it in this browser and you'll land back here signed in.`,
          );
        }
      }
    } catch {
      setFormError(
        "We couldn't reach the auth service. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const passwordDescribedBy =
    [
      fieldErrors.password ? passwordErrorId : null,
      mode === "signup" ? passwordHintId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_36rem_at_50%_-8%,oklch(0.62_0.16_258/0.18),transparent_70%)]"
      />

      <div className="relative w-full max-w-sm">
        <header className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex size-11 items-center justify-center rounded-xl border border-border bg-panel shadow-lg shadow-black/30">
            <Blocks className="size-5 text-primary" aria-hidden />
          </span>
          <h1 className="font-heading text-lg font-semibold tracking-tight text-foreground">
            MCP Agent Studio
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Compose agents from your MCP servers&rsquo; tools.
          </p>
        </header>

        <section className="rounded-xl border border-border bg-panel p-6 shadow-xl shadow-black/40">
          <div
            role="tablist"
            aria-label="Account access"
            className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
          >
            {MODES.map((m) => {
              const selected = mode === m.id;
              return (
                <button
                  key={m.id}
                  ref={(el) => {
                    tabRefs.current[m.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${m.id}`}
                  aria-selected={selected}
                  aria-controls={panelId}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => switchMode(m.id)}
                  onKeyDown={onTabKeyDown}
                  className={`h-8 cursor-pointer rounded-md text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    selected
                      ? "bg-panel-raised text-foreground shadow-sm shadow-black/30"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <form
            id={panelId}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-${mode}`}
            onSubmit={onSubmit}
            noValidate
            className="space-y-4"
          >
            {notice && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-accent"
              >
                <span className="flex items-start gap-2">
                  <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{notice}</span>
                </span>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                <span className="flex items-start gap-2">
                  <CircleAlert
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden
                  />
                  <span>{formError}</span>
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor={emailId}
                className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Email
              </label>
              <div className="relative">
                <Mail
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  ref={emailRef}
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  spellCheck={false}
                  autoFocus
                  placeholder="you@example.com"
                  value={email}
                  disabled={busy}
                  aria-invalid={fieldErrors.email ? true : undefined}
                  aria-describedby={
                    fieldErrors.email ? emailErrorId : undefined
                  }
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email)
                      setFieldErrors((prev) => ({
                        ...prev,
                        email: undefined,
                      }));
                  }}
                  className={INPUT_CLASS}
                />
              </div>
              {fieldErrors.email && (
                <p
                  id={emailErrorId}
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={passwordId}
                className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  ref={passwordRef}
                  id={passwordId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === "signin" ? "current-password" : "new-password"
                  }
                  placeholder="••••••••"
                  value={password}
                  disabled={busy}
                  aria-invalid={fieldErrors.password ? true : undefined}
                  aria-describedby={passwordDescribedBy}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password)
                      setFieldErrors((prev) => ({
                        ...prev,
                        password: undefined,
                      }));
                  }}
                  className={`${INPUT_CLASS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p
                  id={passwordErrorId}
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {fieldErrors.password}
                </p>
              )}
              {mode === "signup" && (
                <p id={passwordHintId} className="text-xs text-muted-foreground">
                  At least 6 characters.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-primary text-sm font-semibold text-on-primary transition-[background-color,transform,opacity] duration-150 ease-out hover:bg-primary/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
            >
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  {mode === "signin" ? "Signing in…" : "Creating account…"}
                </>
              ) : (
                <>
                  {mode === "signin" ? "Sign in" : "Create account"}
                  <ArrowRight className="size-4" aria-hidden />
                </>
              )}
            </button>
          </form>
        </section>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 text-accent" aria-hidden />
          Your servers and agents are visible only to your account.
        </p>
      </div>
    </main>
  );
}
