"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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
      <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row">
        <Input
          type="search"
          placeholder="Search events or venues..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex gap-2">
          <Button type="submit">Search</Button>
          {search ? (
            <Button type="button" variant="neutral" onClick={handleClear}>
              Clear
            </Button>
          ) : null}
        </div>
      </form>

      {error ? (
        <div className="rounded-base border-2 border-border bg-background p-4 text-sm">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-foreground/70">Loading events...</p>
      ) : events.length === 0 ? (
        <Card className="bg-secondary-background">
          <CardHeader>
            <CardTitle>No events found</CardTitle>
            <CardDescription>
              Try a different search or check back soon.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between bg-secondary-background">
              <CardHeader>
                <Badge>From ₹{(item.basePrice / 100).toLocaleString("en-IN")}</Badge>
                <CardTitle className="mt-2 text-xl">{item.title}</CardTitle>
                <CardDescription>
                  {item.venue} · {new Date(item.date).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </CardDescription>
              </CardHeader>

              <CardContent className="text-sm text-foreground/80">
                {item.description}
              </CardContent>

              <CardFooter>
                <Link
                  href={`/events/${item.id}`}
                  className={buttonVariants({ className: "w-full" })}
                >
                  View Seats
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
