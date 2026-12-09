"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  MapPin,
  Search,
  Ticket,
} from "lucide-react";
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
import { Input } from "@/components/ui/input";

type EventItem = {
  id: string;
  title: string;
  venue: string;
  date: string;
  description: string;
  basePrice: number;
};

const eventCardAccents = ["bg-[#dbe4ff]", "bg-[#ffd8cf]", "bg-highlight"];

export function EventsCatalog() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function fetchEvents(query: string) {
    setLoading(true);
    setError("");

    const url = query.trim()
      ? `/api/events?q=${encodeURIComponent(query.trim())}`
      : "/api/events";

    try {
      const response = await fetch(url);
      if (!response.ok) {
        setError("Could not load events.");
        return;
      }

      const data = (await response.json()) as { events: EventItem[] };
      setEvents(data.events);
    } catch {
      setError("Could not reach the server. Make sure apps/server is running.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadInitialEvents() {
      try {
        const response = await fetch("/api/events");
        if (cancelled) return;

        if (!response.ok) {
          setError("Could not load events.");
          return;
        }

        const data = (await response.json()) as { events: EventItem[] };
        if (!cancelled) {
          setEvents(data.events);
        }
      } catch {
        if (!cancelled) {
          setError("Could not reach the server. Make sure apps/server is running.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadInitialEvents();

    return () => {
      cancelled = true;
    };
  }, []);

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchEvents(search);
  }

  function handleClear() {
    setSearch("");
    void fetchEvents("");
  }

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground/55" />
          <Input
            type="search"
            placeholder="Search events or venues..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-11 pl-10"
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" className="h-11">
            Search
          </Button>
          {search ? (
            <Button type="button" variant="neutral" className="h-11" onClick={handleClear}>
              Clear
            </Button>
          ) : null}
        </div>
      </form>

      {error ? (
        <div className="rounded-base border-2 border-border bg-secondary-background p-4 text-sm shadow-shadow">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-foreground/70">Loading events...</p>
      ) : events.length === 0 ? (
        <Card className="border-dashed bg-secondary-background text-center">
          <CardHeader>
            <Ticket className="mx-auto size-7 text-coral" />
            <CardTitle className="mt-3">No events found</CardTitle>
            <CardDescription>
              Try a different search or check back soon.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((item, index) => {
            const eventDate = new Date(item.date);

            return (
              <Card
                key={item.id}
                className="group flex flex-col justify-between overflow-hidden bg-secondary-background transition-transform duration-200 hover:-translate-x-1 hover:-translate-y-1"
              >
                <CardHeader className="gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className={`min-w-16 rounded-base border-2 border-border px-2 py-1.5 text-center ${eventCardAccents[index % eventCardAccents.length]}`}>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-foreground/65">
                        {eventDate.toLocaleDateString("en-IN", { month: "short" })}
                      </p>
                      <p className="mt-0.5 text-2xl font-heading leading-none">
                        {eventDate.toLocaleDateString("en-IN", { day: "numeric" })}
                      </p>
                    </div>
                    <Badge className="bg-foreground text-secondary-background">
                      From ₹{(item.basePrice / 100).toLocaleString("en-IN")}
                    </Badge>
                  </div>

                  <div>
                    <CardTitle className="text-xl leading-tight">{item.title}</CardTitle>
                    <CardDescription className="mt-2 flex flex-col gap-1.5 text-foreground/65">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-coral" /> {item.venue}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <CalendarDays className="size-3.5 text-main" />
                        {eventDate.toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="text-sm leading-relaxed text-foreground/75">
                  {item.description}
                </CardContent>

                <CardFooter>
                  <Link
                    href={`/events/${item.id}`}
                    className={buttonVariants({ className: "w-full gap-2" })}
                  >
                    Choose seats <ArrowUpRight className="size-4" />
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
