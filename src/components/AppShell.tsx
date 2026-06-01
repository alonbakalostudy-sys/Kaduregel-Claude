import { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { User } from "lucide-react";
import { cn } from "@/lib/utils";
import { NotificationsBell } from "@/components/NotificationsBell";
import { AppNavMenu } from "@/components/AppNavMenu";

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const onField = location.pathname.startsWith("/field/");
  const onProfile = location.pathname === "/profile";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Minimal top bar — only shown when not on Field screen */}
      {!onField && (
        <header className="sticky top-0 z-30 border-b border-border/50 bg-background/80 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
            <div className="flex items-center gap-1">
              <AppNavMenu triggerClassName="text-muted-foreground hover:text-primary" />
              <Link
                to="/profile"
                aria-label="Profile"
                className={cn(
                  "size-9 rounded-full border border-border/70 grid place-items-center text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors",
                  onProfile && "text-primary border-primary/50",
                )}
              >
                <User className="h-4 w-4" />
              </Link>
            </div>
            <div className="flex items-center gap-1">
              <NotificationsBell />
            </div>
          </div>
        </header>
      )}

      <main className={cn("flex-1 mx-auto w-full max-w-2xl px-4 py-4", !onField && "pb-8")}>
        {children}
      </main>
    </div>
  );
}
