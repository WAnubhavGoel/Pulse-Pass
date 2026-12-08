import { Suspense } from "react";
import { SeatMap } from "@/components/seat-map";

async function EventSeatLoader({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  return <SeatMap eventId={eventId} />;
}

export default function EventDetailPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <Suspense fallback={<p className="text-sm text-foreground/70">Loading event...</p>}>
        <EventSeatLoader params={params} />
      </Suspense>
    </div>
  );
}
