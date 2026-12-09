"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { io } from "socket.io-client";
import { Radio, Zap } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type EventDetails = {
  id: string;
  title: string;
  venue: string;
  date: string;
  description: string;
  basePrice: number;
};

type SeatItem = {
  id: string;
  eventId: string;
  rowLabel: string;
  seatNumber: number;
  price: number;
  status: "AVAILABLE" | "HELD" | "BOOKED";
};

export function SeatMap({ eventId }: { eventId: string }) {
  const router = useRouter();
  const { data: session } = authClient.useSession();

  const [event, setEvent] = useState<EventDetails | null>(null);
  const [seats, setSeats] = useState<SeatItem[]>([]);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [error, setError] = useState("");

  async function refreshSeats() {
    try {
      const response = await fetch(`/api/events/${eventId}/seats`);
      if (!response.ok) {
        setError("Could not load seat map.");
        return;
      }

      const data = (await response.json()) as {
        event: EventDetails;
        seats: SeatItem[];
      };

      setEvent(data.event);
      setSeats(data.seats);
      // Drop any selected seat that became HELD or BOOKED on refresh.
      setSelectedSeatIds((prev) =>
        prev.filter((id) =>
          data.seats.some((seat) => seat.id === id && seat.status === "AVAILABLE"),
        ),
      );
    } catch {
      setError("Could not reach the server. Please check that apps/server is running.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadSeats() {
      try {
        const response = await fetch(`/api/events/${eventId}/seats`);
        if (cancelled) return;

        if (!response.ok) {
          setError("Event not found or unavailable.");
          return;
        }

        const data = (await response.json()) as {
          event: EventDetails;
          seats: SeatItem[];
        };

        if (!cancelled) {
          setEvent(data.event);
          setSeats(data.seats);
        }
      } catch {
        if (!cancelled) {
          setError("Could not reach the server. Please check that apps/server is running.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadSeats();

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    const socketUrl =
      process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";
    const socket = io(socketUrl, { withCredentials: true });
    let connectedBefore = false;

    socket.on("connect", () => {
      setLiveConnected(true);
      socket.emit("join:event", eventId);

      // Reload seat state from REST on reconnect so missed socket messages heal.
      if (connectedBefore) {
        void fetch(`/api/events/${eventId}/seats`)
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { event: EventDetails; seats: SeatItem[] } | null) => {
            if (!data) return;
            setEvent(data.event);
            setSeats(data.seats);
            setSelectedSeatIds((prev) =>
              prev.filter((id) =>
                data.seats.some(
                  (seat) => seat.id === id && seat.status === "AVAILABLE",
                ),
              ),
            );
          })
          .catch(() => {
            // Ignore transient reconnect fetch failures; next reconnect or click retries.
          });
      }
      connectedBefore = true;
    });

    socket.on("disconnect", () => {
      setLiveConnected(false);
    });

    socket.on(
      "seat:locked",
      (payload: { eventId: string; seatIds: string[] }) => {
        if (payload.eventId !== eventId) return;
        const lockedSet = new Set(payload.seatIds);
        setSeats((prev) =>
          prev.map((seat) =>
            lockedSet.has(seat.id) && seat.status !== "BOOKED"
              ? { ...seat, status: "HELD" }
              : seat,
          ),
        );
        setSelectedSeatIds((prev) => prev.filter((id) => !lockedSet.has(id)));
      },
    );

    socket.on(
      "seat:released",
      (payload: { eventId: string; seatIds: string[] }) => {
        if (payload.eventId !== eventId) return;
        const releasedSet = new Set(payload.seatIds);
        setSeats((prev) =>
          prev.map((seat) =>
            releasedSet.has(seat.id) && seat.status !== "BOOKED"
              ? { ...seat, status: "AVAILABLE" }
              : seat,
          ),
        );
      },
    );

    socket.on(
      "seat:booked",
      (payload: { eventId: string; seatIds: string[] }) => {
        if (payload.eventId !== eventId) return;
        const bookedSet = new Set(payload.seatIds);
        setSeats((prev) =>
          prev.map((seat) =>
            bookedSet.has(seat.id) ? { ...seat, status: "BOOKED" } : seat,
          ),
        );
        setSelectedSeatIds((prev) => prev.filter((id) => !bookedSet.has(id)));
      },
    );

    return () => {
      socket.emit("leave:event", eventId);
      socket.disconnect();
    };
  }, [eventId]);

  function toggleSeat(seat: SeatItem) {
    if (seat.status !== "AVAILABLE") {
      return;
    }

    setError("");
    setIdempotencyKey(crypto.randomUUID());
    setSelectedSeatIds((prev) =>
      prev.includes(seat.id)
        ? prev.filter((id) => id !== seat.id)
        : [...prev, seat.id],
    );
  }

  async function handleHoldSeats() {
    if (selectedSeatIds.length === 0) {
      return;
    }

    if (!session) {
      router.push("/sign-in");
      return;
    }

    setSubmitting(true);
    setError("");

    const key = idempotencyKey || crypto.randomUUID();
    if (!idempotencyKey) {
      setIdempotencyKey(key);
    }

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          eventId,
          seatIds: selectedSeatIds,
          idempotencyKey: key,
        }),
      });

      const text = await response.text();
      const data = text ? JSON.parse(text) : null;

      if (response.status === 401) {
        router.push("/sign-in");
        return;
      }

      if (!response.ok) {
        setError(data?.error?.message ?? "Could not hold selected seats.");
        await refreshSeats();
        return;
      }

      router.push(`/bookings/${data.booking.id}`);
    } catch {
      setError("Could not reach the booking server. Make sure apps/server is running and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-foreground/70">Loading seat map...</p>;
  }

  if (!event) {
    return (
      <Card className="bg-secondary-background">
        <CardHeader>
          <CardTitle>Event not found</CardTitle>
          <CardDescription>{error || "This event does not exist."}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Link href="/events" className="font-heading text-sm underline">
            Back to Events
          </Link>
        </CardFooter>
      </Card>
    );
  }

  const rowLabels = Array.from(new Set(seats.map((seat) => seat.rowLabel)));
  const selectedSeats = seats.filter((seat) => selectedSeatIds.includes(seat.id));
  const totalAmount = selectedSeats.reduce((sum, seat) => sum + seat.price, 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Link href="/events" className="w-fit text-sm font-heading underline underline-offset-4">
          ← Back to Events
        </Link>
        <Badge className="gap-2 bg-highlight text-foreground">
          <Radio className="size-3.5 fill-current" /> Live seat map
        </Badge>
        <h1 className="text-3xl font-heading tracking-[-0.04em] sm:text-4xl">{event.title}</h1>
        <p className="text-sm text-foreground/75">
          {event.venue} ·{" "}
          {new Date(event.date).toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
        <p className="max-w-2xl text-sm text-foreground/80">{event.description}</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden bg-secondary-background">
          <CardHeader className="border-b-2 border-border pb-2">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-lg">Select Seats</CardTitle>
              <Badge className={liveConnected ? "bg-highlight text-foreground" : "bg-[#e8e4dc] text-foreground"}>
                <Radio className={liveConnected ? "mr-1 size-3 fill-current" : "mr-1 size-3"} />
                {liveConnected ? "Live" : "Connecting"}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge className="bg-secondary-background text-foreground">
                <span className="size-2 rounded-full border border-border bg-secondary-background" /> Available
              </Badge>
              <Badge className="bg-main text-main-foreground">
                <span className="size-2 rounded-full border border-current bg-main-foreground" /> Selected
              </Badge>
              <Badge className="bg-[#f7c948] text-foreground">
                <span className="size-2 rounded-full border border-border bg-[#f7c948]" /> Held
              </Badge>
              <Badge className="bg-[#e8e4dc] text-foreground/65">
                <span className="size-2 rounded-full border border-border bg-[#e8e4dc]" /> Booked
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-6 pt-1">
            <div className="flex items-center justify-center gap-2 rounded-base border-2 border-border bg-foreground py-3 text-center font-mono text-xs font-semibold uppercase tracking-[0.2em] text-secondary-background shadow-[3px_3px_0px_0px_var(--border)]">
              <Zap className="size-3.5 fill-current" /> Stage / Screen
            </div>

            <div className="flex flex-col gap-3">
              {rowLabels.map((rowLabel) => {
                const rowSeats = seats.filter((seat) => seat.rowLabel === rowLabel);

                return (
                  <div key={rowLabel} className="flex items-center gap-3 rounded-base border-2 border-transparent p-2 transition-colors hover:border-border/20">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-base border-2 border-border bg-highlight font-mono text-sm font-heading">
                      {rowLabel}
                    </span>
                    <div className="grid flex-1 grid-cols-4 gap-2 sm:grid-cols-8">
                      {rowSeats.map((seat) => {
                        const isSelected = selectedSeatIds.includes(seat.id);
                        const isAvailable = seat.status === "AVAILABLE";

                        let seatClasses =
                          "bg-secondary-background text-foreground hover:-translate-y-0.5 hover:bg-highlight";
                        if (seat.status === "BOOKED") {
                          seatClasses =
                            "bg-[#e8e4dc] text-foreground/35 line-through cursor-not-allowed";
                        } else if (seat.status === "HELD") {
                          seatClasses =
                            "bg-[#f7c948] text-foreground cursor-not-allowed";
                        } else if (isSelected) {
                          seatClasses =
                            "bg-main text-main-foreground shadow-[2px_2px_0px_0px_var(--border)]";
                        }

                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => toggleSeat(seat)}
                            title={`${seat.rowLabel}${seat.seatNumber} — ₹${(seat.price / 100).toLocaleString("en-IN")} (${seat.status})`}
                            className={`h-10 rounded-base border-2 border-border font-mono text-xs font-heading transition-colors ${seatClasses}`}
                          >
                            {seat.rowLabel}
                            {seat.seatNumber}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="h-fit overflow-hidden bg-secondary-background [--card-spacing:0px] lg:sticky lg:top-24">
          <CardHeader className="border-b-2 border-border bg-highlight px-6 py-6">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-lg">Booking Summary</CardTitle>
              <Badge className="bg-secondary-background text-foreground">
                {selectedSeats.length} selected
              </Badge>
            </div>
            <CardDescription>
              Seats are held for 10 minutes once you reserve.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 px-6 py-6">
            {error ? (
              <div className="rounded-base border-2 border-border bg-background p-3 text-sm">
                {error}
              </div>
            ) : null}

            {selectedSeats.length === 0 ? (
              <p className="text-sm text-foreground/70">
                Click any available seat to add it to your selection.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {selectedSeats.map((seat) => (
                  <div
                    key={seat.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="font-mono font-heading">
                      Seat {seat.rowLabel}
                      {seat.seatNumber}
                    </span>
                    <span>₹{(seat.price / 100).toLocaleString("en-IN")}</span>
                  </div>
                ))}

                <div className="mt-3 flex items-center justify-between border-t-2 border-border pt-3 font-heading">
                  <span>Total</span>
                  <span className="text-xl">₹{(totalAmount / 100).toLocaleString("en-IN")}</span>
                </div>
              </div>
            )}
          </CardContent>

          <CardFooter className="px-6 pb-6">
            <Button
              type="button"
              className="w-full"
              disabled={selectedSeats.length === 0 || submitting}
              onClick={handleHoldSeats}
            >
              {submitting
                ? "Holding seats..."
                : session
                  ? "Hold These Seats"
                  : "Sign in to Reserve"}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
