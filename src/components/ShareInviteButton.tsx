import { useState, MouseEvent } from "react";
import { Mail } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { InviteShareContent } from "./InviteShareContent";

type Props = {
  inviteToken?: string | null;
  whatsappGroupUrl?: string | null;
  fieldName?: string;
  className?: string;
  iconClassName?: string;
  ariaLabel?: string;
  label?: string;
};

export function ShareInviteButton({
  inviteToken,
  whatsappGroupUrl,
  fieldName,
  className,
  iconClassName,
  ariaLabel = "Share invite",
  label,
}: Props) {
  const [open, setOpen] = useState(false);

  const stopProp = (e: MouseEvent) => {
    e.stopPropagation();
  };
  const stopAll = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          onClick={stopProp}
          className={cn(
            "inline-flex items-center justify-center rounded-md hover:bg-foreground/10 transition-colors",
            label
              ? "h-10 px-3 py-2 gap-1.5 border border-input bg-background hover:bg-accent hover:text-accent-foreground text-sm font-medium min-w-0"
              : "h-8 w-8",
            className,
          )}
        >
          <Mail className={cn("h-4 w-4 shrink-0", iconClassName)} />
          {label && <span className="truncate">{label}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3" onClick={stopAll}>
        <InviteShareContent
          inviteToken={inviteToken}
          whatsappGroupUrl={whatsappGroupUrl}
          fieldName={fieldName}
        />
      </PopoverContent>
    </Popover>
  );
}
