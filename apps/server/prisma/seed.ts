import "dotenv/config";
import { prisma } from "../src/lib/prisma.js";

const events = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Neon Pulse Live",
    venue: "Indiranagar Amphitheatre, Bengaluru",
    date: new Date("2027-02-14T19:30:00.000Z"),
    description:
      "An electric synthwave and indie live showcase featuring three headline acts.",
    basePrice: 79900,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Systems & Scale Conf",
    venue: "HICC Auditorium, Hyderabad",
    date: new Date("2027-03-05T09:00:00.000Z"),
    description:
      "Full-day engineering conference on distributed systems, databases, and real-time backends.",
    basePrice: 149900,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    title: "Late Night Standup Special",
    venue: "Habitat Studio, Mumbai",
    date: new Date("2027-02-20T21:00:00.000Z"),
    description:
      "Ninety minutes of unscripted crowd work and new material in an intimate theater.",
    basePrice: 49900,
  },
];

const rows = ["A", "B", "C", "D"];
const seatsPerRow = 8;

async function main() {
  for (const eventData of events) {
    const event = await prisma.event.upsert({
      where: { id: eventData.id },
      update: {
        title: eventData.title,
        venue: eventData.venue,
        date: eventData.date,
        description: eventData.description,
        basePrice: eventData.basePrice,
      },
      create: eventData,
    });

    const seatRows = [];

    for (const rowLabel of rows) {
      // Front row seats (Row A) carry a 25% premium over basePrice.
      const price =
        rowLabel === "A"
          ? Math.round(event.basePrice * 1.25)
          : event.basePrice;

      for (let seatNumber = 1; seatNumber <= seatsPerRow; seatNumber++) {
        seatRows.push({
          eventId: event.id,
          rowLabel,
          seatNumber,
          price,
        });
      }
    }

    await prisma.seat.createMany({
      data: seatRows,
      skipDuplicates: true,
    });
  }

  const eventCount = await prisma.event.count();
  const seatCount = await prisma.seat.count();
  console.log(`Seed complete: ${eventCount} events, ${seatCount} seats.`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
