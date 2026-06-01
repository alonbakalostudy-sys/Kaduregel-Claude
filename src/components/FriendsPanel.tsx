import { useEffect, useState } from "react";
import { Users2, Search, Check, X, Send, Phone, BadgeCheck, ShieldQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { normalizePhone } from "@/lib/contacts";
import { pushNotifications } from "@/lib/notifications";

type ProfileLite = { id: string; nickname: string; phone: string | null };
type FriendRow = { id: string; user_id: string; friend_id: string };
type Req = {
  id: string;
  requester_id: string;
  addressee_id: string | null;
  addressee_phone: string | null;
  message: string | null;
  status: "pending" | "accepted" | "rejected";
};
type Verif = { id: string; subject_user_id: string | null; phone: string; verified_by: string };

export function FriendsPanel() {
  const { user } = useAuth();
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [requests, setRequests] = useState<Req[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, ProfileLite>>({});
  const [verifs, setVerifs] = useState<Verif[]>([]);
  const [search, setSearch] = useState("");
  const [searchPhone, setSearchPhone] = useState("");
  const [composing, setComposing] = useState<{ to: ProfileLite | null; phone?: string } | null>(null);

  const load = async () => {
    if (!user) return;
    const [{ data: fr }, { data: rq }, { data: vf }] = await Promise.all([
      supabase.from("friends").select("*").or(`user_id.eq.${user.id},friend_id.eq.${user.id}`),
      supabase.from("friend_requests").select("*").or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`).order("created_at", { ascending: false }),
      supabase.from("phone_verifications").select("id, subject_user_id, phone, verified_by"),
    ]);
    setFriends((fr as FriendRow[]) ?? []);
    setRequests((rq as Req[]) ?? []);
    setVerifs((vf as Verif[]) ?? []);

    // hydrate profiles
    const ids = new Set<string>();
    (fr as FriendRow[] | null)?.forEach((f) => { ids.add(f.user_id); ids.add(f.friend_id); });
    (rq as Req[] | null)?.forEach((r) => { ids.add(r.requester_id); if (r.addressee_id) ids.add(r.addressee_id); });
    if (ids.size > 0) {
      const { data } = await supabase.from("profiles").select("id, nickname, phone").in("id", Array.from(ids));
      const map: Record<string, ProfileLite> = {};
      (data ?? []).forEach((p: ProfileLite) => { map[p.id] = p; });
      setProfilesById(map);
    }
  };

  useEffect(() => { load(); }, [user?.id]);

  if (!user) return null;
  const friendIds = new Set(friends.map((f) => (f.user_id === user.id ? f.friend_id : f.user_id)));
  const incoming = requests.filter((r) => r.addressee_id === user.id && r.status === "pending");
  const outgoing = requests.filter((r) => r.requester_id === user.id && r.status === "pending");

  const accept = async (r: Req) => {
    if (!user) return;
    const { error } = await supabase.from("friends").insert({ user_id: r.requester_id, friend_id: user.id } as never);
    if (error && !error.message.includes("duplicate")) return toast.error(error.message);
    await supabase.from("friend_requests").update({ status: "accepted", resolved_at: new Date().toISOString() } as never).eq("id", r.id);
    await pushNotifications([{
      user_id: r.requester_id, kind: "request_approved",
      title: "Friend request accepted", body: `You're now friends.`, link: "/profile",
    }]);
    toast.success("Friend added");
    load();
  };
  const decline = async (r: Req) => {
    await supabase.from("friend_requests").update({ status: "rejected", resolved_at: new Date().toISOString() } as never).eq("id", r.id);
    load();
  };
  const removeFriend = async (otherId: string) => {
    const link = friends.find((f) =>
      (f.user_id === user.id && f.friend_id === otherId) || (f.friend_id === user.id && f.user_id === otherId));
    if (!link) return;
    await supabase.from("friends").delete().eq("id", link.id);
    load();
  };

  const sendByPhone = async () => {
    const norm = normalizePhone(searchPhone);
    if (!norm || norm.length < 6) return toast.error("Enter a phone number with country code");
    // try to match an existing user
    const { data: profs } = await supabase.from("profiles").select("id, nickname, phone");
    const match = (profs as ProfileLite[] | null)?.find((p) => normalizePhone(p.phone) === norm);
    if (match && match.id === user.id) return toast.error("That's you 😅");
    setComposing({ to: match ?? null, phone: norm });
  };

  return (
    <div className="space-y-4">
      {/* Phone verification status */}
      <PhoneVerifyCard verifs={verifs} />

      {/* Incoming */}
      {incoming.length > 0 && (
        <div>
          <h3 className="mb-2 font-display text-lg">Friend requests ({incoming.length})</h3>
          <ul className="space-y-2">
            {incoming.map((r) => {
              const p = profilesById[r.requester_id];
              return (
                <li key={r.id} className="rounded-2xl bg-card p-3 shadow-card">
                  <div className="flex items-start gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-pitch text-lg text-primary-foreground">⚽</div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{p?.nickname ?? "Player"}</p>
                      {r.message && <p className="mt-0.5 text-sm text-muted-foreground">"{r.message}"</p>}
                    </div>
                    <Button size="icon" variant="default" onClick={() => accept(r)} className="h-8 w-8"><Check className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => decline(r)} className="h-8 w-8"><X className="h-4 w-4" /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Send by phone */}
      <div className="rounded-2xl bg-card p-4 shadow-card">
        <h3 className="mb-2 font-display text-lg">Add a friend</h3>
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input value={searchPhone} onChange={(e) => setSearchPhone(e.target.value)} placeholder="+972 50 123 4567" inputMode="tel" />
            <Button onClick={sendByPhone}><Send className="h-4 w-4" /></Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            We'll find them in the app. If they're not here yet, you can send them a sign-up link.
          </p>
        </div>
      </div>

      {/* Friends list */}
      <div>
        <h3 className="mb-2 flex items-center gap-2 font-display text-lg">
          <Users2 className="h-4 w-4" /> Friends ({friendIds.size})
        </h3>
        <div className="relative mb-2">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search friends" className="pl-8" />
        </div>
        {friendIds.size === 0 ? (
          <p className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-6 text-center text-sm text-muted-foreground">No friends yet.</p>
        ) : (
          <ul className="space-y-2">
            {Array.from(friendIds).map((fid) => {
              const p = profilesById[fid];
              const verified = verifs.some((v) => v.subject_user_id === fid);
              if (search && p && !p.nickname.toLowerCase().includes(search.toLowerCase())) return null;
              return (
                <li key={fid} className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-card">
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-pitch text-lg text-primary-foreground">⚽</div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 font-bold">
                      {p?.nickname ?? "Player"}
                      {verified && <BadgeCheck className="h-3.5 w-3.5 text-primary" />}
                    </p>
                    {p?.phone && (
                      <p className="text-xs text-muted-foreground">{p.phone}</p>
                    )}
                  </div>
                  <PhoneAttestButtons profile={p} verifs={verifs} onChanged={load} />
                  <Button size="sm" variant="ghost" onClick={() => removeFriend(fid)}>Remove</Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Outgoing */}
      {outgoing.length > 0 && (
        <div>
          <h3 className="mb-2 font-display text-lg">Sent ({outgoing.length})</h3>
          <ul className="space-y-1">
            {outgoing.map((r) => (
              <li key={r.id} className="rounded-xl bg-muted/40 px-3 py-2 text-sm">
                → {r.addressee_id ? (profilesById[r.addressee_id]?.nickname ?? "Player") : r.addressee_phone}
                <span className="ml-2 text-xs text-muted-foreground">pending</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {composing && (
        <ComposeFriendDialog
          to={composing.to}
          phone={composing.phone}
          onClose={() => { setComposing(null); load(); setSearchPhone(""); }}
        />
      )}
    </div>
  );
}

function ComposeFriendDialog({ to, phone, onClose }: { to: ProfileLite | null; phone?: string; onClose: () => void }) {
  const { user } = useAuth();
  const [msg, setMsg] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!user) return;
    setSending(true);
    const { error } = await supabase.from("friend_requests").insert({
      requester_id: user.id,
      addressee_id: to?.id ?? null,
      addressee_phone: to ? null : (phone ?? null),
      message: msg.trim() || null,
    } as never);
    setSending(false);
    if (error) return toast.error(error.message);
    if (to) {
      await pushNotifications([{
        user_id: to.id, kind: "friend_request",
        title: "New friend request",
        body: msg.trim() || `Wants to be friends.`, link: "/profile",
      }]);
    }
    toast.success(to ? "Request sent" : "Saved — share a sign-up link to invite them");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-foreground/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm space-y-3 rounded-3xl bg-card p-5 shadow-glow" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-display text-xl">Send friend request</h3>
        <p className="text-sm text-muted-foreground">
          To: <span className="font-bold text-foreground">{to?.nickname ?? phone ?? "—"}</span>
          {!to && <span className="ml-1 rounded bg-warning/20 px-1 text-[10px] uppercase tracking-wider text-warning">not on Kaduregel yet</span>}
        </p>
        <Textarea placeholder="Hey! Let's connect ⚽" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={240} rows={3} />
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose} className="flex-1">Cancel</Button>
          <Button onClick={send} disabled={sending} className="flex-1">{sending ? "Sending…" : "Send"}</Button>
        </div>
      </div>
    </div>
  );
}

function PhoneVerifyCard({ verifs }: { verifs: Verif[] }) {
  const { user, profile } = useAuth();
  if (!user || !profile?.phone) return null;
  const myVerifs = verifs.filter((v) => v.subject_user_id === user.id && normalizePhone(v.phone) === normalizePhone(profile.phone));
  return (
    <div className={`flex items-center gap-3 rounded-2xl p-3 ${myVerifs.length > 0 ? "bg-success/15" : "bg-warning/10"}`}>
      {myVerifs.length > 0 ? <BadgeCheck className="h-5 w-5 text-success" /> : <ShieldQuestion className="h-5 w-5 text-warning" />}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">
          {myVerifs.length > 0 ? `Phone verified by ${myVerifs.length} friend${myVerifs.length > 1 ? "s" : ""}` : "Phone not yet verified"}
        </p>
        <p className="text-[11px] text-muted-foreground">
          Friends can vouch for your number from their friends list. No SMS cost.
        </p>
      </div>
    </div>
  );
}

function PhoneAttestButtons({ profile, verifs, onChanged }: { profile?: ProfileLite; verifs: Verif[]; onChanged: () => void }) {
  const { user } = useAuth();
  if (!user || !profile || !profile.phone) return null;
  const phoneN = normalizePhone(profile.phone);
  const mine = verifs.find((v) => v.subject_user_id === profile.id && v.verified_by === user.id && normalizePhone(v.phone) === phoneN);

  const toggle = async () => {
    if (mine) {
      await supabase.from("phone_verifications").delete().eq("id", mine.id);
    } else {
      const { error } = await supabase.from("phone_verifications").insert({
        subject_user_id: profile.id, phone: profile.phone, verified_by: user.id,
      } as never);
      if (error) return toast.error(error.message);
    }
    onChanged();
  };

  return (
    <Button size="icon" variant={mine ? "default" : "outline"} onClick={toggle} className="h-8 w-8" title={mine ? "Remove your verification" : "Verify this phone"}>
      {mine ? <BadgeCheck className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
    </Button>
  );
}
