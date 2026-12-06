import { useState } from "react";
import { supabase } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, MailCheck } from "lucide-react";

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
  </svg>
);

const friendlyError = (message = "") => {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match. If you used Spendsibly before the move, choose \"Create account\" once with the same email.";
  if (/email not confirmed/i.test(message)) return "Please confirm your email first — check your inbox for the link we sent.";
  if (/already registered|already exists/i.test(message)) return "There's already an account with this email. Try signing in, or reset your password.";
  if (/password should be at least/i.test(message)) return "Please use a password with at least 8 characters.";
  if (/rate limit/i.test(message)) return "Too many tries — please wait a minute and try again.";
  return message || "Something went wrong. Please try again.";
};

export default function Login() {
  const [mode, setMode] = useState("signin"); // signin | signup | forgot
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState(""); // email a link was sent to
  const [sentKind, setSentKind] = useState(""); // confirm | reset

  const switchMode = (m) => { setMode(m); setError(""); };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        if (password.length < 8) throw new Error("Password should be at least 8 characters");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) { setSentTo(email); setSentKind("confirm"); }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setSentTo(email); setSentKind("reset");
      }
    } catch (err) {
      setError(friendlyError(err.message));
    }
    setBusy(false);
  };

  const google = async () => {
    setError("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) setError(friendlyError(error.message));
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-white to-slate-100 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <img src="/logo.png" alt="Spendsibly" className="h-20 w-auto mx-auto" />
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
          {sentTo ? (
            <div className="text-center space-y-3">
              <MailCheck className="h-10 w-10 mx-auto text-slate-700" />
              <h1 className="text-xl font-semibold text-slate-900">Check your email</h1>
              <p className="text-sm text-slate-600">
                {sentKind === "confirm"
                  ? <>We sent a link to <strong>{sentTo}</strong>. Click it to finish creating your account — if you used Spendsibly before, your budget will be waiting.</>
                  : <>We sent a password reset link to <strong>{sentTo}</strong>.</>}
              </p>
              <Button variant="ghost" className="w-full" onClick={() => { setSentTo(""); switchMode("signin"); }}>
                Back to sign in
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-semibold text-slate-900 mb-1">
                {mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password"}
              </h1>
              <p className="text-sm text-slate-500 mb-6">
                {mode === "forgot" ? "We'll email you a link to choose a new password." : "Track your spending, sensibly."}
              </p>

              {mode !== "forgot" && (
                <>
                  <Button type="button" variant="outline" className="w-full h-11 gap-2" onClick={google}>
                    <GoogleIcon /> Continue with Google
                  </Button>
                  <div className="flex items-center gap-3 my-5 text-xs text-slate-400">
                    <div className="h-px flex-1 bg-slate-200" />or<div className="h-px flex-1 bg-slate-200" />
                  </div>
                </>
              )}

              <form onSubmit={submit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" autoComplete="email" required value={email}
                    onChange={(e) => setEmail(e.target.value)} className="h-11" />
                </div>
                {mode !== "forgot" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      {mode === "signin" && (
                        <button type="button" className="text-xs text-slate-500 hover:text-slate-900" onClick={() => switchMode("forgot")}>
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <Input id="password" type="password" required minLength={mode === "signup" ? 8 : undefined}
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
                  </div>
                )}

                {error && <p className="text-sm text-red-600">{error}</p>}

                <Button type="submit" className="w-full h-11 bg-slate-900 hover:bg-slate-800" disabled={busy}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
                </Button>
              </form>

              <p className="text-sm text-slate-600 text-center mt-6">
                {mode === "signin" ? (
                  <>New here? <button className="font-medium text-slate-900 underline-offset-2 hover:underline" onClick={() => switchMode("signup")}>Create an account</button></>
                ) : (
                  <>Already have an account? <button className="font-medium text-slate-900 underline-offset-2 hover:underline" onClick={() => switchMode("signin")}>Sign in</button></>
                )}
              </p>
            </>
          )}
        </div>

        {!sentTo && mode !== "forgot" && (
          <div className="mt-6 rounded-xl bg-slate-100 p-4 text-sm text-slate-600">
            <p className="font-medium text-slate-800 mb-1">Used Spendsibly before?</p>
            Your budget moved with you. Use <strong>Continue with Google</strong> if that's how you signed in,
            or <strong>Create an account</strong> once with the same email you used before.
          </div>
        )}
      </div>
    </div>
  );
}
