import { WeekendApp } from "@/components/weekend/weekend-app";

export default async function Home({ searchParams }: PageProps<"/">) {
  const { today } = await searchParams;
  // Development-only override (?today=2026-12-12) to try the outing-day flow on a weekday.
  const override =
    process.env.NODE_ENV !== "production" && typeof today === "string"
      ? new Date(`${today}T09:00:00+09:00`)
      : undefined;
  const now = override && !Number.isNaN(override.getTime()) ? override : undefined;

  return <WeekendApp now={now} />;
}
