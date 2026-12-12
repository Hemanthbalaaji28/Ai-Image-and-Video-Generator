import type { Metadata } from "next";
import { CreationsView } from "@/components/gallery/CreationsView";

export const metadata: Metadata = { title: "My creations" };

export default function CreationsPage() {
  return <CreationsView />;
}
