"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type BookingListItem = {
  id: string;
  status: string;
  totalAmount: number;
  expiresAt: string;
  createdAt: string;
  event: {
    id: string;
    title: string;
    venue: string;
    date: string;
  };
  bookingSeats: Array<{
    id: string;
    seat: {
      rowLabel: string;
      seatNumber: number;
    };
  }>;
};

export function BookingsList() {
  const { data: session, isPending } = authClient.useSession();
  const [bookings, setBookings] = useState<BookingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isPending) return;
    if (!session) {
      return;
    }

    let cancelled = false;

    async function loadBookings() {
      const response = await fetch("/api/bookings/me", {
        credentials: "include",
      });

      if (cancelled) return;

      if (!response.ok) {
        setError("Could not load bookings.");
        setLoading(false);
        return;
      }

      const data = (await response.json()) as { bookings: BookingListItem[] };
      if (!cancelled) {
        setBookings(data.bookings);
        setLoading(false);
      }
    }

    void loadBookings();

    return () => {
      cancelled = true;
    };
  }, [session, isPending]);

  if (isPending) {
    return <p className="text-sm text-foreground/70">Checking session...</p>;
  }

  if (!session) {
    return (
      <Card className="max-w-lg bg-secondary-background">
        <CardHeader>
          <CardTitle>Sign in required</CardTitle>
          <CardDescription>
            Sign in to view your seat holds and confirmed bookings.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Link href="/sign-in" className={buttonVariants()}>
            Sign in
          </Link>
        </CardFooter>
      </Card>
    );
  }

  if (loading) {
    return <p className="text-sm text-foreground/70">Loading bookings...</p>;
  }

  if (error) {
    return (
      <div className="rounded-base border-2 border-border bg-secondary-background p-4 text-sm shadow-shadow">
        {error}
      </div>
    );
  }

  if (bookings.length === 0) {
    return (
      <Card className="max-w-lg bg-secondary-background">
        <CardHeader>
          <CardTitle>No bookings yet</CardTitle>
          <CardDescription>
            Pick an event and select seats to start a booking.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Link href="/events" className={buttonVariants()}>
            Browse Events
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {bookings.map((booking) => (
        <Card key={booking.id} className="bg-secondary-background transition-transform duration-200 hover:-translate-x-1 hover:-translate-y-1">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-xl">{booking.event.title}</CardTitle>
              <Badge
                className={
                  booking.status === "CONFIRMED"
                    ? "bg-highlight text-foreground"
                    : booking.status === "PENDING"
                      ? "bg-[#dbe4ff] text-foreground"
                      : "bg-[#e8e4dc] text-foreground"
                }
              >
                {booking.status}
              </Badge>
            </div>
            <CardDescription className="flex flex-wrap gap-x-2 gap-y-1">
              <span>{booking.event.venue}</span>
              <span>·</span>
              <span>
                {new Date(booking.event.date).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-wrap items-center justify-between gap-4 text-sm">
            <div className="flex flex-wrap gap-2">
              {booking.bookingSeats.map((item) => (
                <Badge key={item.id} variant="neutral" className="font-mono">
                  {item.seat.rowLabel}
                  {item.seat.seatNumber}
                </Badge>
              ))}
            </div>
            <span className="font-heading">
              ₹{(booking.totalAmount / 100).toLocaleString("en-IN")}
            </span>
          </CardContent>

          <CardFooter>
            <Link
              href={`/bookings/${booking.id}`}
              className={buttonVariants({ variant: "neutral", size: "sm" })}
            >
              View Booking
            </Link>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
