import type { Metadata } from "next";
import { StudioVideo } from "@/components/create/StudioVideo";

export const metadata: Metadata = { title: "Create video" };

export default function CreateVideoPage() {
  return <StudioVideo />;
}
