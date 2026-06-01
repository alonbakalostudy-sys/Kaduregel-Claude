import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * PhoneInput — keeps the country prefix anchored on the left so it's never
 * accidentally deleted while typing. Stores the full E.164-ish value
 * ("+972501234567") in the parent via onChange.
 */
export const DEFAULT_PHONE_PREFIX = "+972";

export function stripPrefix(full: string, prefix = DEFAULT_PHONE_PREFIX): string {
  if (!full) return "";
  const trimmed = full.replace(/\s+/g, "");
  if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length);
  // Fallback: also tolerate user-typed "972..." without +
  if (trimmed.startsWith(prefix.replace("+", ""))) return trimmed.slice(prefix.length - 1);
  return trimmed.replace(/^\+/, "");
}

type Props = {
  value: string;                                // full value e.g. "+972501234567" or ""
  onChange: (full: string) => void;
  prefix?: string;                              // default "+972"
  placeholder?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
};

export function PhoneInput({
  value, onChange, prefix = DEFAULT_PHONE_PREFIX, placeholder = "50 123 4567", id, className, disabled,
}: Props) {
  // Local state holds only the part AFTER the prefix.
  const [local, setLocal] = React.useState<string>(() => stripPrefix(value, prefix));

  // Sync if parent resets value externally
  React.useEffect(() => {
    setLocal(stripPrefix(value, prefix));
  }, [value, prefix]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Keep digits and spaces only — prevents pasted "+972..." from doubling the prefix.
    const cleaned = e.target.value.replace(/[^\d\s-]/g, "");
    setLocal(cleaned);
    const compact = cleaned.replace(/\s+|-/g, "");
    onChange(compact ? `${prefix}${compact}` : "");
  };

  return (
    <div
      className={cn(
        "flex h-10 w-full items-stretch overflow-hidden rounded-md border border-input bg-background ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
        disabled && "opacity-50",
        className,
      )}
    >
      <span
        aria-hidden
        className="grid select-none place-items-center bg-muted px-3 text-sm font-medium text-muted-foreground"
      >
        {prefix}
      </span>
      <Input
        id={id}
        value={local}
        onChange={handleChange}
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={placeholder}
        disabled={disabled}
        className="h-full flex-1 rounded-none border-0 bg-transparent px-3 focus-visible:ring-0 focus-visible:ring-offset-0"
      />
    </div>
  );
}
