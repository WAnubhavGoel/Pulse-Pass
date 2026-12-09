import { Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BookingsList } from "@/components/bookings-list";

export default function BookingsPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
      <div className="rounded-base border-2 border-border bg-secondary-background p-6 shadow-shadow sm:p-8">
        <Badge className="gap-2 bg-[#dbe4ff] text-foreground">
          <Ticket className="size-3.5" /> Your ticket desk
        </Badge>
        <h1 className="mt-4 text-4xl font-heading tracking-[-0.05em] sm:text-5xl">My Bookings</h1>
        <p className="mt-3 text-sm leading-relaxed text-foreground/75 sm:text-base">
          View active holds, confirmed tickets, and cancelled reservations.
        </p>
      </div>
      <BookingsList />
    </div>
  );
}
