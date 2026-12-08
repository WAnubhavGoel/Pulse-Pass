import { Suspense } from "react";
import { BookingDetail } from "@/components/booking-detail";

async function BookingDetailLoader({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = await params;
  return <BookingDetail bookingId={bookingId} />;
}

export default function BookingDetailPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <Suspense fallback={<p className="text-sm text-foreground/70">Loading booking...</p>}>
        <BookingDetailLoader params={params} />
      </Suspense>
    </div>
  );
}
