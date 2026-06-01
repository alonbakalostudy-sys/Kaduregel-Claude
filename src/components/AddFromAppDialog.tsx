import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Search, Users, History, UserCircle2 } from "lucide-react";

type Profile = { id: string; nickname: string; avatar_url: string | null };
type ManualP = { id: string; nickname: string };

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  fieldId: string;
  onAdded: () => void;
  /** If false, added players land as pending join requests (default true). */
  autoApprove?: boolean;
  /** When provided, recorded on pending inserts so we can track who added whom. */
  adderParticipantId?: string | null;
};

export function AddFromAppDialog({ open, onOpenChange, fieldId, onAdded, autoApprove = true, adderParticipantId = null }: Props) {
  const { user } = useAuth();
  const [tab, setTab] = useState<"friends" | "recent" | "manuals">("friends");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const [friends, setFriends] = useState<Profile[]>([]);
  const [recent, setRecent] = useState<Profile[]>([]);
  const [manuals, setManuals] = useState<ManualP[]>([]);
  const [addedUserIds, setAddedUserIds] = useState<Set<string>>(new Set());
  const [addedManualIds, setAddedManualIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open) { setQ(""); setTab("friends"); void loadAll(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const loadAll = async () => {
    if (!user) return;
    // Already-added participants on this field (so we can mark/disable them)
    const { data: parts } = await supabase
      .from("field_participants")
      .select("user_id, manual_player_id")
      .eq("field_id", fieldId);
    setAddedUserIds(new Set((parts ?? []).map((p) => p.user_id).filter(Boolean) as string[]));
    setAddedManualIds(new Set((parts ?? []).map((p) => p.manual_player_id).filter(Boolean) as string[]));

    // Friends
    const { data: fr } = await supabase
      .from("friends")
      .select("user_id, friend_id")
      .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`);
    const friendIds = Array.from(new Set(((fr ?? []) as { user_id: string; friend_id: string }[])
      .map((f) => (f.user_id === user.id ? f.friend_id : f.user_id))));
    if (friendIds.length) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, nickname, avatar_url")
        .in("id", friendIds);
      setFriends((profs as Profile[] | null) ?? []);
    } else setFriends([]);

    // Recent teammates: anyone (not me) who was a participant in any field I was in,
    // ordered by most recent participation.
    const { data: myFields } = await supabase
      .from("field_participants")
      .select("field_id")
      .eq("user_id", user.id);
    const myFieldIds = Array.from(new Set(((myFields ?? []) as { field_id: string }[]).map((m) => m.field_id)));
    if (myFieldIds.length) {
      const { data: mates } = await supabase
        .from("field_participants")
        .select("user_id, created_at")
        .in("field_id", myFieldIds)
        .not("user_id", "is", null)
        .neq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(200);
      const seen = new Set<string>();
      const orderedIds: string[] = [];
      ((mates ?? []) as { user_id: string }[]).forEach((m) => {
        if (m.user_id && !seen.has(m.user_id)) { seen.add(m.user_id); orderedIds.push(m.user_id); }
      });
      if (orderedIds.length) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, nickname, avatar_url")
          .in("id", orderedIds.slice(0, 50));
        const byId = new Map((profs as Profile[] | null ?? []).map((p) => [p.id, p]));
        setRecent(orderedIds.slice(0, 50).map((id) => byId.get(id)).filter(Boolean) as Profile[]);
      } else setRecent([]);
    } else setRecent([]);

    // Past manual players I created
    const { data: mps } = await supabase
      .from("manual_players")
      .select("id, nickname")
      .eq("created_by", user.id)
      .order("last_added_at" as never, { ascending: false })
      .limit(100);
    setManuals((mps as ManualP[] | null) ?? []);
  };

  const addUser = async (uid: string, name: string) => {
    setBusy(uid);
    const insertRow: Record<string, unknown> = {
      field_id: fieldId,
      user_id: uid,
      status: autoApprove ? "approved" : "pending",
    };
    if (autoApprove) {
      insertRow.approved_by = user!.id;
      insertRow.approved_at = new Date().toISOString();
    } else if (adderParticipantId) {
      insertRow.adder_participant_id = adderParticipantId;
    }
    const { error } = await supabase.from("field_participants").insert(insertRow as never);
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(autoApprove ? `${name} added` : `${name} added — waiting for admin approval`);
    setAddedUserIds((s) => new Set(s).add(uid));
    onAdded();
  };

  const addManual = async (mp: ManualP) => {
    setBusy(mp.id);
    const { error } = await supabase.from("field_participants").insert({
      field_id: fieldId,
      manual_player_id: mp.id,
      status: autoApprove ? "approved" : "pending",
      ...(!autoApprove && adderParticipantId ? { adder_participant_id: adderParticipantId } : {}),
    } as never);
    if (!error) {
      await supabase
        .from("manual_players")
        .update({ last_added_field_id: fieldId, last_added_at: new Date().toISOString() } as never)
        .eq("id", mp.id);
    }
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(autoApprove ? `${mp.nickname} added` : `${mp.nickname} added — waiting for admin approval`);
    setAddedManualIds((s) => new Set(s).add(mp.id));
    onAdded();
  };

  const filterByQ = <T extends { nickname: string }>(arr: T[]) =>
    !q.trim() ? arr : arr.filter((p) => p.nickname.toLowerCase().includes(q.trim().toLowerCase()));

  const fFriends = useMemo(() => filterByQ(friends), [friends, q]);
  const fRecent = useMemo(() => filterByQ(recent), [recent, q]);
  const fManuals = useMemo(() => filterByQ(manuals), [manuals, q]);

  const renderUserList = (list: Profile[], emptyMsg: string) => (
    <div className="max-h-[50vh] overflow-y-auto pr-1">
      {list.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{emptyMsg}</p>
      ) : (
        <ul className="divide-y divide-border">
          {list.map((p) => {
            const already = addedUserIds.has(p.id);
            return (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  {p.avatar_url ? (
                    <img src={p.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" />
                  ) : (
                    <div className="grid h-7 w-7 place-items-center rounded-full bg-muted">
                      <UserCircle2 className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )}
                  <span className="truncate text-sm font-medium">{p.nickname}</span>
                </div>
                <Button
                  size="sm"
                  variant={already ? "secondary" : "default"}
                  disabled={already || busy === p.id}
                  className="h-7 px-3 text-xs"
                  onClick={() => addUser(p.id, p.nickname)}
                >
                  {already ? "✓ Added" : busy === p.id ? "…" : "Add"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Add from app</DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name…"
            className="pl-8"
          />
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="friends" className="text-xs">
              <Users className="mr-1 h-3.5 w-3.5" />Friends
            </TabsTrigger>
            <TabsTrigger value="recent" className="text-xs">
              <History className="mr-1 h-3.5 w-3.5" />Recent
            </TabsTrigger>
            <TabsTrigger value="manuals" className="text-xs">
              <UserCircle2 className="mr-1 h-3.5 w-3.5" />Past adds
            </TabsTrigger>
          </TabsList>

          <TabsContent value="friends">
            {renderUserList(fFriends, "No friends yet — add some from the Friends panel.")}
          </TabsContent>
          <TabsContent value="recent">
            {renderUserList(fRecent, "No recent teammates yet.")}
          </TabsContent>
          <TabsContent value="manuals">
            <div className="max-h-[50vh] overflow-y-auto pr-1">
              {fManuals.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">No manual players yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {fManuals.map((m) => {
                    const already = addedManualIds.has(m.id);
                    return (
                      <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                        <span className="truncate text-sm font-medium">{m.nickname}</span>
                        <Button
                          size="sm"
                          variant={already ? "secondary" : "default"}
                          disabled={already || busy === m.id}
                          className="h-7 px-3 text-xs"
                          onClick={() => addManual(m)}
                        >
                          {already ? "✓ Added" : busy === m.id ? "…" : "Add"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
