import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Coins, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

type Team = { team_key: string; name: string; color: string };

export function CoinTossDialog({
  open, onOpenChange, teams,
}: { open: boolean; onOpenChange: (v: boolean) => void; teams: Team[] }) {
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<Team | null>(null);

  const flip = () => {
    setSpinning(true);
    setWinner(null);
    setTimeout(() => {
      const w = teams[Math.floor(Math.random() * teams.length)];
      setWinner(w);
      setSpinning(false);
    }, 1400);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            <Coins className="inline h-5 w-5 mr-1" />Coin toss
          </DialogTitle>
        </DialogHeader>

        <div className="grid place-items-center py-6">
          <div
            className={cn(
              "grid h-32 w-32 place-items-center rounded-full text-5xl shadow-glow transition-transform duration-300",
              spinning && "animate-spin",
              winner && "scale-110",
            )}
            style={{ background: winner ? winner.color : "linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-glow)))" }}
          >
            {winner ? "🏆" : "⚽"}
          </div>

          {winner && !spinning && (
            <div className="mt-4 text-center">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Winner</p>
              <p className="font-display text-3xl" style={{ color: winner.color }}>{winner.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">plays first</p>
            </div>
          )}
          {!winner && !spinning && (
            <p className="mt-4 text-sm text-muted-foreground">Tap flip to decide</p>
          )}
        </div>

        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={flip} disabled={spinning} className="bg-gradient-pitch">
            <RefreshCw className={cn("mr-1 h-4 w-4", spinning && "animate-spin")} />
            {winner ? "Flip again" : "Flip"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
