export async function downloadMedia(url: string, filename: string): Promise<void> {
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export function filenameFor(id: string, type: "image" | "video", mime: string | null): string {
  const ext = mime?.includes("png")
    ? "png"
    : mime?.includes("webp")
      ? "webp"
      : mime?.includes("webm")
        ? "webm"
        : type === "video"
          ? "mp4"
          : "jpg";
  return `artflow-${id.slice(0, 8)}.${ext}`;
}
