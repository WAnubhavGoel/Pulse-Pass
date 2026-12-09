import { Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EventsCatalog } from "@/components/events-catalog";

export default function EventsPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
      <div className="rounded-base border-2 border-border bg-secondary-background p-6 shadow-shadow sm:p-8">
        <Badge className="gap-2 bg-highlight text-foreground">
          <Radio className="size-3.5 fill-current" /> Live event inventory
        </Badge>
        <h1 className="mt-4 text-4xl font-heading tracking-[-0.05em] sm:text-5xl">
          Find the vibe. Pick the seat.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-foreground/75 sm:text-base">
          Pick an event to inspect live seat availability and reserve seats.
        </p>
      </div>
      <EventsCatalog />
    </div>
  );
}
