import { BookingsList } from "@/components/bookings-list";

export default function BookingsPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-12 sm:px-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-heading tracking-tight">My Bookings</h1>
        <p className="text-sm text-foreground/75">
          View active holds, confirmed tickets, and cancelled reservations.
        </p>
      </div>
      <BookingsList />
    </div>
  );
}
