import { useState, MouseEvent } from "react";
import { Copy, MessageCircle, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type Props = {
  inviteToken?: string | null;
  whatsappGroupUrl?: string | null;
  fieldName?: string;
};

/**
 * Shared invite/WhatsApp share content used by both the envelope popover
 * (ShareInviteButton) and the inline pre-game invite section.
 */
export function InviteShareContent({ inviteToken, whatsappGroupUrl, fieldName }: Props) {
  const [showInviteLink, setShowInviteLink] = useState(false);
  const [showWaLink, setShowWaLink] = useState(false);

  const inviteUrl = inviteToken
    ? `${window.location.origin}/join/${inviteToken}`
    : "";

  const stop = (e: MouseEvent) => e.stopPropagation();

  const copyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast.success("Invite link copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };

  const copyWa = async () => {
    if (!whatsappGroupUrl) return;
    try {
      await navigator.clipboard.writeText(whatsappGroupUrl);
      toast.success("WhatsApp group link copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };

  return (
    <div className="space-y-3" onClick={stop}>
      {fieldName && (
        <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground truncate">
          {fieldName}
        </p>
      )}

      {/* Copy invite */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 justify-start min-w-0"
            onClick={copyInvite}
            disabled={!inviteUrl}
          >
            <Copy className="mr-2 h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Copy game invitation</span>
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0"
            onClick={() => setShowInviteLink((v) => !v)}
            disabled={!inviteUrl}
            aria-label="Show invite link"
          >
            {showInviteLink ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
        {showInviteLink && inviteUrl && (
          <p className="break-all rounded-md bg-muted/40 px-2 py-1.5 font-mono text-[11px] select-all">
            {inviteUrl}
          </p>
        )}
      </div>

      {/* WhatsApp group */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          {whatsappGroupUrl ? (
            <Button
              size="sm"
              variant="outline"
              className="flex-1 justify-start min-w-0 bg-success/10 hover:bg-success/20"
              asChild
            >
              <a href={whatsappGroupUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                <MessageCircle className="mr-2 h-3.5 w-3.5 shrink-0" />
                <span className="truncate">WhatsApp group</span>
              </a>
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="flex-1 justify-start text-muted-foreground !whitespace-normal h-auto min-h-9 py-1.5 text-left items-start"
              disabled
              title="admin didn't set whatsapp group for this game"
            >
              <MessageCircle className="mr-2 h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span className="text-[11px] leading-snug break-words">admin didn't set whatsapp group for this game</span>
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0"
            onClick={() => setShowWaLink((v) => !v)}
            disabled={!whatsappGroupUrl}
            aria-label="Show WhatsApp group link"
          >
            {showWaLink ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
        {showWaLink && whatsappGroupUrl && (
          <div className="space-y-1">
            <p className="break-all rounded-md bg-muted/40 px-2 py-1.5 font-mono text-[11px] select-all">
              {whatsappGroupUrl}
            </p>
            <Button size="sm" variant="ghost" className="h-7 w-full text-[11px]" onClick={copyWa}>
              <Copy className="mr-1 h-3 w-3" /> Copy link
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
