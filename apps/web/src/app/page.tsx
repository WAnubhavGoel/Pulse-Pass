import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-16 px-4 py-16 sm:px-6 sm:py-24">
      <section className="flex max-w-2xl flex-col items-start gap-6">
        <Badge>Real-Time Seat Booking</Badge>
        <h1 className="text-4xl font-heading tracking-tight sm:text-5xl">
          Pick your seats. Lock them without double-booking.
        </h1>
        <p className="text-base leading-relaxed text-foreground/80 sm:text-lg">
          Browse events on a live seat map, hold seats for a short checkout
          window, and confirm your booking with Razorpay.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/events" className={buttonVariants({ size: "lg" })}>
            Browse Events
          </Link>
          <Link
            href="/sign-in"
            className={buttonVariants({ variant: "neutral", size: "lg" })}
          >
            Sign in
          </Link>
        </div>
      </section>

      <section className="grid gap-6 sm:grid-cols-3">
        <Card className="bg-secondary-background">
          <CardHeader>
            <Badge variant="neutral">Step 1</Badge>
            <CardTitle className="mt-2 text-lg">Temporary Hold</CardTitle>
            <CardDescription>
              Selected seats lock atomically in Redis while you check out.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-foreground/75">
            If your checkout window expires or fails, seats automatically become
            available again.
          </CardContent>
        </Card>

        <Card className="bg-secondary-background">
          <CardHeader>
            <Badge variant="neutral">Step 2</Badge>
            <CardTitle className="mt-2 text-lg">Live Seat Updates</CardTitle>
            <CardDescription>
              Other attendees see seat changes immediately via Socket.io.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-foreground/75">
            Held, available, and booked states stay synchronized across active
            browser sessions.
          </CardContent>
        </Card>

        <Card className="bg-secondary-background">
          <CardHeader>
            <Badge variant="neutral">Step 3</Badge>
            <CardTitle className="mt-2 text-lg">Confirmed Booking</CardTitle>
            <CardDescription>
              PostgreSQL verifies availability before confirming payment.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-foreground/75">
            Two overlapping requests can never confirm the same seat twice.
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
