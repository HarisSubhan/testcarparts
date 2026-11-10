import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { api, demoCredentials } from "@/lib/api-client";
import { BrandMark } from "@/components/app/brand-mark";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Gauge, Boxes, User, Lock, Eye, EyeOff, Sparkles } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — AutoParts POS" },
      { name: "description", content: "Sign in to AutoParts POS with your username or email to manage billing, stock and accounts." },
      { property: "og:title", content: "Sign in — AutoParts POS" },
      { property: "og:description", content: "Secure access to your spare-parts POS, inventory and accounts." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("login");
  const [showPw, setShowPw] = useState(false);

  const [identifier, setIdentifier] = useState(demoCredentials?.identifier ?? "");
  const [password, setPassword] = useState(demoCredentials?.password ?? "");
  const [resetEmail, setResetEmail] = useState("");

  useEffect(() => {
    if (!loading && session) void navigate({ to: "/dashboard", replace: true });
  }, [loading, session, navigate]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    // The server accepts a username or an email in this field.
    const { data, error } = await api.auth.signInWithPassword({ email: identifier.trim(), password });
    if (error) {
      toast.error(error.message);
      setBusy(false);
      return;
    }
    const { data: prof, error: profError } = await api
      .from("profiles")
      .select("status")
      .eq("id", data.user?.id ?? "")
      .maybeSingle();
    if (profError) {
      // Signed in, but the follow-up request was refused: don't pretend it worked.
      await api.auth.signOut();
      toast.error(`Signed in, but the server rejected the session: ${profError.message}`);
      setBusy(false);
      return;
    }
    if (prof && prof.status !== "active") {
      await api.auth.signOut();
      toast.error("This account has been deactivated. Contact your administrator.");
      setBusy(false);
      return;
    }
    toast.success("Welcome back");
    void navigate({ to: "/dashboard", replace: true });
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await api.auth.resetPasswordForEmail(resetEmail.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("Ask your administrator to reset your password");
  }

  return (
    <main className="auth-scene grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <div className="auth-grid" aria-hidden />
      <div className="auth-orb -left-32 -top-32 size-[30rem]" style={{ background: "var(--auth-glow-1)" }} aria-hidden />
      <div
        className="auth-orb -bottom-40 right-[-8rem] size-[26rem]"
        style={{ background: "var(--auth-glow-2)", animationDelay: "-9s" }}
        aria-hidden
      />

      <section className="relative hidden flex-col justify-between p-12 lg:flex xl:p-16">
        <div className="flex items-center gap-3">
          <BrandMark className="size-12" />
          <div>
            <p className="font-display text-lg font-semibold tracking-tight">AutoParts POS</p>
            <p className="auth-muted text-xs">AI-ready spare-parts management</p>
          </div>
        </div>

        <div className="max-w-xl animate-rise">
          <span className="auth-chip inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium">
            <Sparkles className="size-3.5" /> Smart counter, live inventory
          </span>
          <h2 className="mt-6 text-5xl font-semibold leading-[1.08]">
            Counter billing built for <span className="text-gradient">spare-parts</span> workshops.
          </h2>
          <p className="auth-muted mt-5 max-w-lg text-base leading-relaxed">
            Scan a barcode, pick the customer's vehicle, take partial payment and the stock and customer ledger
            update together — in one atomic step.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-4">
            {[
              { icon: Gauge, label: "Fast POS", sub: "Bill in seconds" },
              { icon: Boxes, label: "Live stock", sub: "Always in sync" },
              { icon: ShieldCheck, label: "Role control", sub: "Per-user access" },
            ].map((f) => (
              <div key={f.label} className="auth-chip rounded-2xl p-4">
                <f.icon className="mb-3 size-5 text-primary" />
                <p className="text-sm font-semibold">{f.label}</p>
                <p className="auth-muted mt-0.5 text-xs">{f.sub}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="auth-muted text-xs">Staff accounts are issued by the Super Admin. No public sign-up.</p>
      </section>

      <section className="relative flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md animate-rise">
          <div className="mb-8 flex flex-col items-center text-center">
            <BrandMark float className="size-24 sm:size-28" />
            <h1 className="mt-4 text-2xl font-semibold sm:text-3xl">Welcome back</h1>
            <p className="auth-muted mt-1 text-sm">Sign in with your username or email</p>
          </div>

          <div className="auth-card rounded-3xl p-6 sm:p-8">
            <Tabs value={mode} onValueChange={setMode}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Sign in</TabsTrigger>
                <TabsTrigger value="forgot">Forgot password</TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-6">
                <form onSubmit={handleLogin} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="identifier">Username or email</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="identifier"
                        type="text"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        placeholder="e.g. admin or admin@shop.com"
                         className="h-11 pl-9 text-foreground"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="password"
                        type={showPw ? "text" : "password"}
                        autoComplete="current-password"
                        required
                         className="h-11 pl-9 pr-10 text-foreground"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
                        aria-label={showPw ? "Hide password" : "Show password"}
                      >
                        {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" className="h-11 w-full brand-gradient text-primary-foreground" disabled={busy}>
                    {busy ? <Loader2 className="size-4 animate-spin" /> : "Sign in"}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    Accounts are created by the Super Admin from Users &amp; Roles.
                  </p>
                </form>
              </TabsContent>

              <TabsContent value="forgot" className="mt-6">
                <form onSubmit={handleReset} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email3">Account email</Label>
                    <Input
                      id="email3"
                      type="email"
                      required
                       className="h-11 text-foreground"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="secondary" className="h-11 w-full" disabled={busy}>
                    {busy ? <Loader2 className="size-4 animate-spin" /> : "Send reset link"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </section>
    </main>
  );
}
