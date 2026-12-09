import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  MapPin,
  Radio,
  ShieldCheck,
  Ticket,
  Zap,
} from "lucide-react";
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
    <div className="mx-auto flex max-w-6xl flex-col gap-16 px-4 py-10 sm:px-6 sm:py-16">
      <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <div className="flex max-w-2xl flex-col items-start gap-6">
          <Badge className="gap-2 bg-highlight px-3 py-1.5 text-foreground">
            <Radio className="size-3.5 fill-current" />
            Live seats. Zero guesswork.
          </Badge>

          <div className="flex flex-col gap-4">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-foreground/65">
              Event booking, reimagined
            </p>
            <h1 className="max-w-xl text-5xl font-heading leading-[0.94] tracking-[-0.06em] sm:text-6xl lg:text-7xl">
              Your next great night deserves a better seat.
            </h1>
          </div>

          <p className="max-w-xl text-base leading-relaxed text-foreground/75 sm:text-lg">
            Find the right event, see seats update live, and reserve your spot
            before someone else gets there first.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/events"
              className={buttonVariants({ size: "lg", className: "gap-2" })}
            >
              Explore events <ArrowUpRight className="size-4" />
            </Link>
            <Link
              href="/sign-in"
              className={buttonVariants({ variant: "neutral", size: "lg" })}
            >
              Sign in
            </Link>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-3 text-sm font-medium text-foreground/75">
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-main" /> Secure checkout
            </span>
            <span className="flex items-center gap-2">
              <Zap className="size-4 text-coral" /> 10-minute seat hold
            </span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:justify-self-end">
          <div className="absolute -left-5 top-12 hidden size-16 rotate-12 rounded-base border-2 border-border bg-coral sm:block" />
          <div className="absolute -right-4 bottom-8 hidden size-12 -rotate-6 rounded-full border-2 border-border bg-highlight sm:block" />

          <div className="relative overflow-hidden rounded-base border-2 border-border bg-secondary-background p-3 shadow-shadow sm:p-4">
            <div className="rounded-base border-2 border-border bg-main p-5 text-main-foreground sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-main-foreground/75">
                    Tonight&apos;s pick
                  </p>
                  <h2 className="mt-3 text-3xl font-heading leading-none tracking-tight sm:text-4xl">
                    Neon Pulse
                    <br />
                    Live
                  </h2>
                </div>
                <span className="flex size-11 items-center justify-center rounded-base border-2 border-current bg-highlight text-foreground">
                  <Ticket className="size-5" />
                </span>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-3 border-y-2 border-dashed border-main-foreground/60 py-4 text-sm">
                <span className="flex items-center gap-2">
                  <CalendarDays className="size-4" /> 14 Feb · 7:30 PM
                </span>
                <span className="flex items-center gap-2">
                  <MapPin className="size-4" /> Bengaluru
                </span>
              </div>

              <div className="mt-5 flex items-end justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-main-foreground/75">
                    Starting from
                  </p>
                  <p className="mt-1 text-2xl font-heading">₹799</p>
                </div>
                <Badge className="bg-highlight text-foreground">32 seats live</Badge>
              </div>
            </div>

            <div className="flex items-center justify-between px-2 pb-1 pt-4 text-xs font-semibold uppercase tracking-[0.16em] text-foreground/65">
              <span>PulsePass ticket</span>
              <span>Seat holds in real time</span>
            </div>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-foreground/60">
              Made for the plan
            </p>
            <h2 className="mt-2 text-3xl font-heading tracking-tight sm:text-4xl">
              Fast, fair, and easy to follow.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-foreground/70">
            A clear booking flow from event discovery to a confirmed seat.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <Card className="bg-secondary-background transition-transform duration-200 hover:-translate-x-1 hover:-translate-y-1">
            <CardHeader>
              <Badge className="bg-highlight text-foreground">01</Badge>
              <CardTitle className="mt-3 text-xl">Pick your view</CardTitle>
              <CardDescription>
                Browse events, compare prices, and see the exact seat map.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-2 text-sm font-medium text-foreground/75">
              <MapPin className="size-4 text-coral" /> Venue and schedule at a glance
            </CardContent>
          </Card>

          <Card className="bg-secondary-background transition-transform duration-200 hover:-translate-x-1 hover:-translate-y-1">
            <CardHeader>
              <Badge className="bg-[#dbe4ff] text-foreground">02</Badge>
              <CardTitle className="mt-3 text-xl">Hold it live</CardTitle>
              <CardDescription>
                Select a seat and lock it while you decide and check out.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-2 text-sm font-medium text-foreground/75">
              <Radio className="size-4 text-main" /> Updates stay in sync for everyone
            </CardContent>
          </Card>

          <Card className="bg-secondary-background transition-transform duration-200 hover:-translate-x-1 hover:-translate-y-1">
            <CardHeader>
              <Badge className="bg-[#ffd8cf] text-foreground">03</Badge>
              <CardTitle className="mt-3 text-xl">Enjoy the show</CardTitle>
              <CardDescription>
                Complete payment and keep your booking details in one place.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-2 text-sm font-medium text-foreground/75">
              <Ticket className="size-4 text-coral" /> A confirmed seat, not a maybe
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
