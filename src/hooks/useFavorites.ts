"use client";

import { useEffect, useState } from "react";
import { getFavorites } from "@/lib/client/favorites";

export function useFavoriteIds(): string[] {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setIds(getFavorites());
    sync();
    window.addEventListener("artflow:favorites-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("artflow:favorites-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return ids;
}
