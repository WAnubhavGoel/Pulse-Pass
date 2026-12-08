"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type BookingDetailData = {
  id: string;
  status: string;
  totalAmount: number;
  expiresAt: string;
  event: {
    id: string;
    title: string;
    venue: string;
    date: string;
  };
  bookingSeats: Array<{
    id: string;
    price: number;
    seat: {
      rowLabel: string;
      seatNumber: number;
    };
  }>;
};

export function BookingDetail({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [booking, setBooking] = useState<BookingDetailData | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [releasing, setReleasing] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isPending || !session) {
      return;
    }

    let cancelled = false;

    async function loadBooking() {
      try {
        const response = await fetch(`/api/bookings/${bookingId}`, {
          credentials: "include",
        });

        if (cancelled) return;

        if (!response.ok) {
          setError("Booking not found.");
          return;
        }

        const data = (await response.json()) as { booking: BookingDetailData };
        if (!cancelled) {
          setBooking(data.booking);
          setSecondsLeft(
            Math.max(
              0,
              Math.floor((new Date(data.booking.expiresAt).getTime() - Date.now()) / 1000),
            ),
          );
        }
      } catch {
        if (!cancelled) {
          setError("Could not reach the server. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadBooking();

    return () => {
      cancelled = true;
    };
  }, [bookingId, session, isPending]);

  useEffect(() => {
    if (!booking || booking.status !== "PENDING") {
      return;
    }

    const interval = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(booking.expiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
    }, 1000);

    return () => clearInterval(interval);
  }, [booking]);

  async function handleReleaseBooking() {
    setReleasing(true);
    setError("");

    try {
      const response = await fetch(`/api/bookings/${bookingId}/release`, {
        method: "POST",
        credentials: "include",
      });

      const text = await response.text();
      const data = text ? JSON.parse(text) : null;

      if (!response.ok) {
        setError(data?.error?.message ?? "Could not release booking.");
        return;
      }

      setBooking(data.booking);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setReleasing(false);
      setDialogOpen(false);
    }
  }

  if (isPending) {
    return <p className="text-sm text-foreground/70">Checking session...</p>;
  }

  if (!session) {
    return (
      <Card className="max-w-lg bg-secondary-background">
        <CardHeader>
          <CardTitle>Sign in required</CardTitle>
          <CardDescription>Sign in to view this booking.</CardDescription>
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
    return <p className="text-sm text-foreground/70">Loading booking...</p>;
  }

  if (!booking) {
    return (
      <Card className="max-w-lg bg-secondary-background">
        <CardHeader>
          <CardTitle>Booking not found</CardTitle>
          <CardDescription>{error || "Could not find this booking."}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Link href="/bookings" className={buttonVariants({ variant: "neutral" })}>
            Back to My Bookings
          </Link>
        </CardFooter>
      </Card>
    );
  }

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");

  return (
    <Card className="max-w-xl bg-secondary-background">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-2xl">{booking.event.title}</CardTitle>
          <Badge variant={booking.status === "CONFIRMED" ? "default" : "neutral"}>
            {booking.status}
          </Badge>
        </div>
        <CardDescription>
          {booking.event.venue} ·{" "}
          {new Date(booking.event.date).toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {error ? (
          <div className="rounded-base border-2 border-border bg-background p-3 text-sm">
            {error}
          </div>
        ) : null}

        {booking.status === "PENDING" ? (
          <div className="flex items-center justify-between rounded-base border-2 border-border bg-background px-4 py-3 text-sm">
            <span>Hold expires in</span>
            <span className="font-mono text-base font-heading">
              {minutes}:{seconds}
            </span>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          {booking.bookingSeats.map((item) => (
            <div key={item.id} className="flex items-center justify-between text-sm">
              <span className="font-mono font-heading">
                Seat {item.seat.rowLabel}
                {item.seat.seatNumber}
              </span>
              <span>₹{(item.price / 100).toLocaleString("en-IN")}</span>
            </div>
          ))}
          <div className="mt-1 flex items-center justify-between border-t-2 border-border pt-3 font-heading">
            <span>Total</span>
            <span>₹{(booking.totalAmount / 100).toLocaleString("en-IN")}</span>
          </div>
        </div>

        {booking.status === "PENDING" ? (
          <p className="text-xs text-foreground/70">
            Razorpay Test Mode payment button will be added here in Phase 8.
          </p>
        ) : null}
      </CardContent>

      <CardFooter className="flex flex-wrap justify-between gap-3">
        <Link
          href={`/events/${booking.event.id}`}
          className={buttonVariants({ variant: "neutral" })}
        >
          Back to Seat Map
        </Link>

        {booking.status === "PENDING" ? (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger
              render={<Button type="button" variant="neutral" />}
            >
              Cancel &amp; Release Seats
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Release held seats?</DialogTitle>
                <DialogDescription>
                  This cancels your pending booking and makes your seats available
                  to other buyers immediately.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button type="button" variant="neutral" />}>
                  Keep Hold
                </DialogClose>
                <Button
                  type="button"
                  disabled={releasing}
                  onClick={handleReleaseBooking}
                >
                  {releasing ? "Releasing..." : "Yes, Release Seats"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        ) : null}
      </CardFooter>
    </Card>
  );
}
