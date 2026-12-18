import { createFileRoute } from "@tanstack/react-router";
import ValueGapApp from "@/components/ValueGapApp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ypper — one calm step a day" },
      { name: "description", content: "Calm work sessions, micro-steps and routines towards your big goal – entirely without guilt. Everything is saved locally." },
      { property: "og:title", content: "Ypper — one calm step a day" },
      { property: "og:description", content: "Two choices a day towards your big goal. Everything is saved locally." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ValueGapApp,
});
