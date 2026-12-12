import type { Metadata } from "next";
import { TimelineView } from "@/components/moment-pages";
import { timelineOf } from "@/lib/site/moment-pages";
import { site } from "@/lib/site/source";

export const metadata: Metadata = { title: "Timeline" };

export default async function Timeline() {
  return <TimelineView months={await timelineOf(site())} />;
}
