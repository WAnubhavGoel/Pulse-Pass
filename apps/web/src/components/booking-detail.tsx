"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { Check, Clock3, Ticket } from "lucide-react";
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
  razorpayOrderId: string | null;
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

type RazorpayInstance = {
  open: () => void;
  on: (
    event: "payment.failed",
    handler: (response: { error?: { description?: string } }) => void,
  ) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      order_id: string;
      prefill?: {
        name?: string;
        email?: string;
      };
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => void;
      modal?: {
        ondismiss?: () => void;
      };
    }) => RazorpayInstance;
  }
}

export function BookingDetail({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const [booking, setBooking] = useState<BookingDetailData | null>(null);
  const [razorpayKeyId, setRazorpayKeyId] = useState(
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? "",
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [scriptReady, setScriptReady] = useState(false);
  const [paying, setPaying] = useState(false);
  const [verifying, setVerifying] = useState(false);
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

        const data = (await response.json()) as {
          booking: BookingDetailData;
          razorpayKeyId?: string;
        };
        if (!cancelled) {
          setBooking(data.booking);
          if (data.razorpayKeyId) {
            setRazorpayKeyId(data.razorpayKeyId);
          }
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

    let expiryTimeout: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const refreshIfExpired = () => {
      expiryTimeout = setTimeout(() => {
        void fetch(`/api/bookings/${booking.id}`, { credentials: "include" })
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { booking: BookingDetailData } | null) => {
            if (!cancelled && data?.booking && data.booking.status !== "PENDING") {
              setBooking(data.booking);
            }
          })
          .catch(() => {
            // Ignore transient network errors; user can reload if needed.
          });
      }, 1500);
    };

    const interval = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(booking.expiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);

      if (remaining === 0) {
        clearInterval(interval);
        refreshIfExpired();
      }
    }, 1000);

    if (new Date(booking.expiresAt).getTime() <= Date.now()) {
      clearInterval(interval);
      refreshIfExpired();
    }

    return () => {
      cancelled = true;
      clearInterval(interval);
      if (expiryTimeout) {
        clearTimeout(expiryTimeout);
      }
    };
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

  function handlePayNow() {
    if (!booking) {
      return;
    }

    if (!window.Razorpay) {
      setError("Razorpay checkout is still loading. Please try again.");
      return;
    }

    if (!booking.razorpayOrderId || !razorpayKeyId) {
      setError("Payment order is missing for this booking. Create a new hold.");
      return;
    }

    setError("");
    setPaying(true);

    const checkout = new window.Razorpay({
      key: razorpayKeyId,
      amount: booking.totalAmount,
      currency: "INR",
      name: "PulsePass",
      description: `${booking.event.title} (${booking.bookingSeats.length} seat${booking.bookingSeats.length === 1 ? "" : "s"})`,
      order_id: booking.razorpayOrderId,
      prefill: {
        name: session?.user.name ?? undefined,
        email: session?.user.email ?? undefined,
      },
      handler: async (paymentResponse) => {
        setVerifying(true);
        try {
          const response = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              bookingId: booking.id,
              razorpay_order_id: paymentResponse.razorpay_order_id,
              razorpay_payment_id: paymentResponse.razorpay_payment_id,
              razorpay_signature: paymentResponse.razorpay_signature,
            }),
          });

          const text = await response.text();
          const data = text ? JSON.parse(text) : null;

          if (data?.booking) {
            setBooking(data.booking);
          }

          if (!response.ok) {
            setError(
              data?.error?.message ??
                "Could not verify payment. Please refresh your booking.",
            );
            return;
          }

          router.refresh();
        } catch {
          setError(
            "Payment succeeded, but verification failed. Refresh to check booking status.",
          );
        } finally {
          setVerifying(false);
          setPaying(false);
        }
      },
      modal: {
        ondismiss: () => {
          setPaying(false);
        },
      },
    });

    checkout.on("payment.failed", (failure) => {
      setPaying(false);
      setError(
        failure.error?.description ??
          "Payment failed. You can retry while your hold is active.",
      );
    });

    checkout.open();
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
    <>
      <Script
        id="razorpay-checkout"
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
        onError={() =>
          setError("Could not load Razorpay checkout script. Refresh the page.")
        }
      />

      <Card className="max-w-xl overflow-hidden bg-secondary-background [--card-spacing:0px]">
        <CardHeader className="border-b-2 border-border bg-[#dbe4ff] px-6 py-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-2xl tracking-tight">{booking.event.title}</CardTitle>
            <Badge
              className={
                booking.status === "CONFIRMED"
                  ? "bg-highlight text-foreground"
                  : booking.status === "PENDING"
                    ? "bg-secondary-background text-foreground"
                    : "bg-[#e8e4dc] text-foreground"
              }
            >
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

        <CardContent className="flex flex-col gap-5 px-6 py-6">
          {error ? (
            <div className="rounded-base border-2 border-border bg-background p-3 text-sm">
              {error}
            </div>
          ) : null}

          {booking.status === "PENDING" ? (
            <div className="flex items-center justify-between rounded-base border-2 border-border bg-highlight px-4 py-3 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <Clock3 className="size-4" /> Hold expires in
              </span>
              <span className="font-mono text-base font-heading">
                {minutes}:{seconds}
              </span>
            </div>
          ) : null}

          {booking.status === "CONFIRMED" ? (
            <div className="flex items-center gap-2 rounded-base border-2 border-border bg-main px-4 py-3 text-sm font-heading text-main-foreground">
              <Check className="size-4" /> Booking confirmed. Your seats are reserved.
            </div>
          ) : null}

          {booking.status === "REFUND_REQUIRED" ? (
            <div className="rounded-base border-2 border-border bg-background px-4 py-3 text-sm">
              Seats were no longer available when payment completed. This booking
              has been marked for refund.
            </div>
          ) : null}

          <div className="flex flex-col gap-2 rounded-base border-2 border-dashed border-border bg-background p-4">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-foreground/60">
              <Ticket className="size-3.5 text-coral" /> Your seats
            </div>
            {booking.bookingSeats.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-sm">
                <span className="font-mono font-heading">
                  Seat {item.seat.rowLabel}
                  {item.seat.seatNumber}
                </span>
                <span>₹{(item.price / 100).toLocaleString("en-IN")}</span>
              </div>
            ))}
            <div className="mt-2 flex items-center justify-between border-t-2 border-border pt-3 font-heading">
              <span>Total</span>
              <span className="text-xl">₹{(booking.totalAmount / 100).toLocaleString("en-IN")}</span>
            </div>
          </div>

          {booking.status === "PENDING" ? (
            <Button
              type="button"
              className="w-full"
              disabled={
                paying ||
                verifying ||
                releasing ||
                !scriptReady ||
                !booking.razorpayOrderId ||
                !razorpayKeyId
              }
              onClick={handlePayNow}
            >
              {verifying
                ? "Verifying payment..."
                : paying
                  ? "Complete payment in Razorpay..."
                  : !scriptReady
                    ? "Loading Razorpay..."
                    : "Pay Now (Test Mode)"}
            </Button>
          ) : null}
        </CardContent>

        <CardFooter className="flex flex-wrap justify-between gap-3 px-6 pb-6">
          <Link
            href={`/events/${booking.event.id}`}
            className={buttonVariants({ variant: "neutral" })}
          >
            Back to Seat Map
          </Link>

          {booking.status === "PENDING" ? (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger
                render={
                  <Button
                    type="button"
                    variant="neutral"
                    disabled={paying || verifying || releasing}
                  />
                }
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
    </>
  );
}
