import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Team = { id: string; team_key: string; name: string; color: string; is_playing: boolean };

export function ReplacePlayingTeamDialog({
  open, onOpenChange, target, benchTeams, onReplace, onCancel,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  target: Team | null;
  benchTeams: Team[];
  onReplace: (benchTeamId: string) => void;
  onCancel: () => void;
}) {
  if (!target) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Bench{" "}
            <span className="rounded-md px-2 py-0.5 text-sm font-extrabold tracking-wider text-white" style={{ background: target.color }}>
              {target.name}
            </span>
            ?
          </DialogTitle>
        </DialogHeader>
        {benchTeams.length === 0 ? (
          <p className="text-sm text-muted-foreground">There are no bench teams to swap with. Add a team first, or move some players around.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Pick a bench team to bring on instead:</p>
            <div className="grid gap-2">
              {benchTeams.map((bt) => (
                <Button
                  key={bt.id}
                  variant="outline"
                  className="justify-start"
                  onClick={() => onReplace(bt.id)}
                >
                  <span className="mr-2 inline-block h-3 w-3 rounded-full" style={{ background: bt.color }} />
                  Replace with {bt.name}
                </Button>
              ))}
            </div>
          </>
        )}
        <div className="flex justify-end">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
