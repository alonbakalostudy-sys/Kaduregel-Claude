import { useEffect, useMemo, useState } from "react";
import { useParams, Navigate, Link, useNavigate } from "react-router-dom";
import { Calendar, MapPin, ArrowRight, UserPlus2 } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { pushNotifications } from "@/lib/notifications";

type FieldPreview = {
  id: string; name: string; game_date: string; location: string | null;
  created_by: string; status: string;
};

export default function JoinField() {
  const { token } = useParams<{ token: string }>();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [field, setField] = useState<FieldPreview | null>(null);
  const [hostName, setHostName] = useState("Organizer");
  const [resolving, setResolving] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [message, setMessage] = useState("");
  const [alsoFriend, setAlsoFriend] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [existing, setExisting] = useState<{ status: string } | null>(null);

  useEffect(() => {
    if (!token) return;
    (async () => {
      setResolving(true);
      const { data } = await supabase.rpc("get_field_by_invite", { _token: token });
      const f = (data as FieldPreview[] | null)?.[0];
      if (!f) { setNotFound(true); setResolving(false); return; }
      setField(f);
      const { data: host } = await supabase
        .from("profiles").select("nickname").eq("id", f.created_by).maybeSingle();
      if (host?.nickname) setHostName(host.nickname);
      setResolving(false);
    })();
  }, [token]);

  useEffect(() => {
    if (!user || !field) return;
    (async () => {
      const { data } = await supabase
        .from("field_participants")
        .select("status").eq("field_id", field.id).eq("user_id", user.id).maybeSingle();
      if (data) setExisting(data as { status: string });
    })();
  }, [user?.id, field?.id]);

  if (!token) return <Navigate to="/" replace />;
  if (loading || resolving) return <CenterMsg>Loading invite…</CenterMsg>;
  if (notFound) return <CenterMsg>This invite link isn't valid anymore.</CenterMsg>;
  if (!user) {
    // bounce to auth, then come back
    sessionStorage.setItem("postLoginRedirect", `/join/${token}`);
    return <Navigate to="/auth" replace />;
  }
  if (!field) return null;

  const dateStr = format(new Date(field.game_date), "EEE MMM d · HH:mm");

  const submit = async () => {
    if (!user || !field) return;
    setSubmitting(true);

    // 1) Create join request (or no-op if already present)
    if (!existing) {
      const { error } = await supabase.from("field_participants").insert({
        field_id: field.id,
        user_id: user.id,
        status: "pending",
        requested_message: message.trim() || null,
      } as never);
      if (error && !error.message.includes("duplicate")) {
        toast.error(error.message);
        setSubmitting(false);
        return;
      }
    }

    // 2) Notify the host of the join request
    await pushNotifications([{
      user_id: field.created_by,
      field_id: field.id,
      kind: "join_request",
      title: "New join request",
      body: `${user.email ?? "A player"} wants to join ${field.name}`,
      link: `/field/${field.id}`,
    }]);

    // 3) Optional friend request to the host
    if (alsoFriend && field.created_by !== user.id) {
      const { data: existingFriend } = await supabase
        .from("friends").select("id")
        .or(`and(user_id.eq.${user.id},friend_id.eq.${field.created_by}),and(user_id.eq.${field.created_by},friend_id.eq.${user.id})`)
        .maybeSingle();
      if (!existingFriend) {
        const { error: frErr } = await supabase.from("friend_requests").insert({
          requester_id: user.id,
          addressee_id: field.created_by,
          message: message.trim() || null,
        } as never);
        if (!frErr) {
          await pushNotifications([{
            user_id: field.created_by,
            kind: "friend_request",
            title: "New friend request",
            body: message.trim() || `From a player joining ${field.name}`,
            link: `/profile`,
          }]);
        }
      }
    }

    setSubmitting(false);
    toast.success("Request sent! The organizer will approve you soon.");
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-gradient-pitch-radial p-6">
      <div className="mx-auto max-w-md space-y-4">
        <Link to="/" className="inline-flex items-center gap-1 text-xs text-primary-foreground/85">
          ← Back to your fields
        </Link>
        <div className="rounded-3xl bg-card p-6 shadow-glow">
          <div className="mb-3 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-gradient-pitch text-2xl text-primary-foreground">⚽</div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{hostName} invited you</p>
              <h1 className="font-display text-2xl leading-tight truncate">{field.name}</h1>
            </div>
          </div>
          <div className="space-y-1 text-sm text-muted-foreground">
            <p className="flex items-center gap-2"><Calendar className="h-3.5 w-3.5" />{dateStr}</p>
            {field.location && <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5" />{field.location}</p>}
          </div>

          {existing ? (
            <div className="mt-5 rounded-xl bg-muted p-3 text-sm">
              {existing.status === "approved"
                ? <>You're already in this field. <Link to={`/field/${field.id}`} className="font-bold text-primary">Open field →</Link></>
                : existing.status === "pending"
                  ? <>Your request is pending — waiting on the organizer.</>
                  : <>Your request was rejected.</>}
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              <div>
                <Label htmlFor="msg" className="text-xs">Add a short note (optional)</Label>
                <Textarea
                  id="msg" value={message} onChange={(e) => setMessage(e.target.value)}
                  placeholder="Hey! I'd love to join 🙌" maxLength={240} rows={3}
                />
              </div>
              <label className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 p-3 text-sm">
                <Checkbox checked={alsoFriend} onCheckedChange={(v) => setAlsoFriend(!!v)} id="friendChk" />
                <span className="flex items-center gap-1.5"><UserPlus2 className="h-3.5 w-3.5" />Also send {hostName} a friend request</span>
              </label>
              <Button onClick={submit} disabled={submitting} size="lg" className="w-full">
                {submitting ? "Sending…" : "Send join request"}
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CenterMsg({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen grid place-items-center bg-gradient-pitch-radial p-6 text-primary-foreground">
      <div className="rounded-2xl bg-card/95 p-6 text-foreground shadow-glow">{children}</div>
    </div>
  );
}
