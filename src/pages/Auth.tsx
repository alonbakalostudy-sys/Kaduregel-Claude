import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth, applyThemeColor } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/PhoneInput";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { randomTagline } from "@/lib/taglines";
import { cn } from "@/lib/utils";
import fieldIcon from "@/assets/icon-field.jpg";

const THEME_PRESETS: { name: string; hsl: string }[] = [
  { name: "Pitch Green", hsl: "142 72% 32%" },
  { name: "Madrid Gold", hsl: "45 90% 45%" },
  { name: "Barça", hsl: "340 75% 38%" },
  { name: "Liverpool", hsl: "0 78% 42%" },
  { name: "Man City", hsl: "200 85% 48%" },
  { name: "Chelsea", hsl: "220 85% 38%" },
  { name: "Juventus", hsl: "0 0% 18%" },
  { name: "Bayern", hsl: "355 80% 42%" },
  { name: "PSG Navy", hsl: "225 70% 28%" },
  { name: "Arsenal", hsl: "5 82% 45%" },
  { name: "Dortmund", hsl: "48 95% 50%" },
  { name: "Inter", hsl: "215 80% 30%" },
];

export default function AuthPage() {
  const { user, profile, loading, signInWithGoogle, signInWithApple, refreshProfile } = useAuth();
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  const [themeColor, setThemeColor] = useState<string>("142 72% 32%");
  const [saving, setSaving] = useState(false);
  const tagline = useMemo(() => randomTagline(), []);

  useEffect(() => {
    if (profile?.nickname) setNickname(profile.nickname);
    if (profile?.phone) setPhone(profile.phone);
    if (profile?.theme_color) setThemeColor(profile.theme_color);
  }, [profile]);

  const pickTheme = (hsl: string) => {
    setThemeColor(hsl);
    applyThemeColor(hsl);
  };

  if (loading) return null;

  // If signed in AND has a real nickname, go home (or restore deep link)
  if (user && profile && profile.nickname && profile.nickname.trim().length >= 2 && !needsNickname(profile)) {
    const redirect = sessionStorage.getItem("postLoginRedirect");
    if (redirect) {
      sessionStorage.removeItem("postLoginRedirect");
      return <Navigate to={redirect} replace />;
    }
    return <Navigate to="/" replace />;
  }

  // Wait until we've actually fetched the profile before deciding to show onboarding —
  // prevents the theme picker from flashing for half a second after Google login.
  if (user && !profile) {
    return <div className="min-h-screen bg-gradient-pitch-radial" />;
  }

  // Nickname onboarding
  if (user) {
    const saveNickname = async () => {
      if (nickname.trim().length < 2) {
        toast.error("Nickname must be at least 2 characters");
        return;
      }
      setSaving(true);
      const cleanedPhone = phone.trim() && phone.trim() !== "+972" ? phone.trim() : null;
      const { error } = await supabase
        .from("profiles")
        .upsert(
          { id: user.id, nickname: nickname.trim(), phone: cleanedPhone, theme_color: themeColor },
          { onConflict: "id" },
        );
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      applyThemeColor(themeColor);
      await refreshProfile();
      toast.success("Welcome to the pitch!");
    };

    return (
      <div className="min-h-screen grid place-items-center bg-gradient-pitch-radial p-6">
        <div className="w-full max-w-sm rounded-3xl bg-card p-8 shadow-glow">
          <div className="mb-6 text-center">
            <img src={fieldIcon} alt="" className="mx-auto mb-3 h-14 w-14 rounded-full object-cover shadow-glow" />
            <h1 className="font-display text-3xl text-foreground">Pick your jersey name</h1>
            <p className="mt-1 text-sm text-muted-foreground">This is how teammates will see you.</p>
          </div>
          <div className="space-y-3">
            <div>
              <Label htmlFor="nick">Nickname</Label>
              <Input
                id="nick"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Striker9"
                maxLength={24}
                autoFocus
              />
            </div>
            <div>
              <Label htmlFor="phone">Phone (for WhatsApp/SMS)</Label>
              <PhoneInput id="phone" value={phone} onChange={setPhone} placeholder="50 123 4567" />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Optional. Lets teammates contact you about matches. You can edit this later.
              </p>
            </div>
            <div>
              <Label>Your team color</Label>
              <div className="mt-1.5 grid grid-cols-6 gap-1.5">
                {THEME_PRESETS.map((p) => {
                  const active = themeColor === p.hsl;
                  return (
                    <button
                      key={p.hsl}
                      type="button"
                      onClick={() => pickTheme(p.hsl)}
                      title={p.name}
                      className={cn(
                        "h-8 w-full rounded-lg border-2 transition",
                        active ? "border-foreground scale-110 shadow-md" : "border-transparent hover:scale-105"
                      )}
                      style={{ background: `hsl(${p.hsl})` }}
                      aria-label={p.name}
                    />
                  );
                })}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">Tap to preview. Changeable anytime in Profile.</p>
            </div>
            <Button onClick={saveNickname} disabled={saving} className="w-full" size="lg">
              {saving ? "Saving..." : "Enter the pitch"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Sign in
  return (
    <div className="min-h-screen flex flex-col bg-gradient-pitch-radial">
      <div className="flex-1 grid place-items-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center text-primary-foreground">
            <img src={fieldIcon} alt="" className="mx-auto mb-4 h-20 w-20 rounded-full object-cover shadow-glow ring-2 ring-primary-foreground/30" />
            <h1 className="font-display text-5xl tracking-wide">KADUREGEL</h1>
            <p className="mt-2 text-primary-foreground/85">Organize your soccer matches.<br />Track every goal.</p>
          </div>

          <div className="space-y-3 rounded-3xl bg-card p-6 shadow-glow">
            <Button onClick={signInWithGoogle} variant="outline" size="lg" className="w-full justify-center gap-3">
              <GoogleIcon /> Continue with Google
            </Button>
            <Button onClick={signInWithApple} size="lg" className="w-full justify-center gap-3 bg-foreground text-background hover:bg-foreground/90">
              <AppleIcon /> Continue with Apple
            </Button>
            <p className="pt-2 text-center text-xs text-muted-foreground">
              {tagline}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function needsNickname(p: { nickname: string }) {
  // Treat email-prefix-style auto-nickname as still needing confirmation only if empty
  return !p.nickname || p.nickname.trim().length < 2;
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
  );
}
function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.32-.05-.16-1.13.39-2.31 1.06-3.06.83-.95 2.21-1.66 3.18-1.69.06.05.06.1.06.15zM20.5 17.16c-.5 1.18-1.13 2.27-1.93 3.18-1.06 1.18-2.55 2.65-4.4 2.66-1.66.02-2.09-1.08-4.34-1.07-2.25.01-2.72 1.09-4.38 1.07-1.85-.02-3.26-1.36-4.32-2.54C-.96 17.16-.86 11.7 2.45 9c1.16-.93 2.65-1.49 4.06-1.49 1.62 0 2.64 1.09 4.36 1.09 1.67 0 2.69-1.09 4.56-1.09 1.34 0 2.77.74 3.78 2.01-3.32 1.82-2.78 6.59 1.29 7.64z"/></svg>
  );
}
