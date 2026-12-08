import Link from "next/link";
import { Ticket } from "lucide-react";
import { AuthNav } from "@/components/auth-nav";
import { buttonVariants } from "@/components/ui/button";

export function Navbar() {
  return (
    <header className="border-b-2 border-border bg-secondary-background">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 font-heading text-lg">
          <span className="flex size-8 items-center justify-center rounded-base border-2 border-border bg-main text-main-foreground shadow-[2px_2px_0px_0px_var(--border)]">
            <Ticket className="size-4" />
          </span>
          <span>PulsePass</span>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/events"
            className={buttonVariants({ variant: "neutral", size: "sm" })}
          >
            Events
          </Link>
          <Link
            href="/bookings"
            className={buttonVariants({ variant: "neutral", size: "sm" })}
          >
            My Bookings
          </Link>
          <AuthNav />
        </nav>
      </div>
    </header>
  );
}
