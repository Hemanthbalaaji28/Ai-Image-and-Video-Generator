import type { Metadata } from "next";
import { CreationsView } from "@/components/gallery/CreationsView";

export const metadata: Metadata = { title: "Favorites" };

export default function FavoritesPage() {
  return <CreationsView favoritesOnly />;
}
