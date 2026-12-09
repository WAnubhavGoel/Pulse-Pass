import Link from "next/link";
import { CalendarDays, Radio, Ticket } from "lucide-react";
import { AuthNav } from "@/components/auth-nav";
import { buttonVariants } from "@/components/ui/button";

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b-2 border-border bg-secondary-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link className="group flex shrink-0 items-center gap-2.5 font-heading text-lg tracking-tight" href="/">
          <span className="flex size-9 items-center justify-center rounded-base border-2 border-border bg-main text-main-foreground shadow-[3px_3px_0px_0px_var(--border)] transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5">
            <Ticket className="size-[18px]" />
          </span>
          <span>Pulse<span className="text-main">Pass</span></span>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3" aria-label="Main navigation">
          <span className="hidden items-center gap-1.5 rounded-full border-2 border-border bg-highlight px-2.5 py-1 text-xs font-semibold md:flex">
            <Radio className="size-3 fill-current" /> Live seats
          </span>
          <Link
            href="/events"
            className={buttonVariants({ variant: "neutral", size: "sm", className: "gap-1.5" })}
          >
            <CalendarDays className="size-3.5" />
            <span className="hidden sm:inline">Events</span>
          </Link>
          <Link
            href="/bookings"
            className={buttonVariants({ variant: "neutral", size: "sm" })}
          >
            <span className="hidden sm:inline">My Bookings</span>
            <span className="sm:hidden">Bookings</span>
          </Link>
          <AuthNav />
        </nav>
      </div>
    </header>
  );
}
