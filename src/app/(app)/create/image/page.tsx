import type { Metadata } from "next";
import { StudioImage } from "@/components/create/StudioImage";

export const metadata: Metadata = { title: "Create image" };

export default function CreateImagePage() {
  return <StudioImage />;
}
