import { EventsCatalog } from "@/components/events-catalog";

export default function EventsPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-12 sm:px-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-heading tracking-tight">Upcoming Events</h1>
        <p className="text-sm text-foreground/75">
          Pick an event to inspect live seat availability and reserve seats.
        </p>
      </div>
      <EventsCatalog />
    </div>
  );
}
