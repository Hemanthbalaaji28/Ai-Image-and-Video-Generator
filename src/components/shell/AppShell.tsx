"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type Profile } from "@/lib/client/api";
import { cn } from "@/lib/client/cn";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Icon } from "@/components/ui/Icon";

const NAV = [
  { href: "/create/image", label: "Create", icon: "add_circle", match: "/create" },
  { href: "/explore", label: "Explore", icon: "explore", match: "/explore" },
  { href: "/creations", label: "My Creations", icon: "photo_library", match: "/creations" },
  { href: "/favorites", label: "Favorites", icon: "favorite", match: "/favorites" },
  { href: "/usage", label: "Usage", icon: "bar_chart", match: "/usage" },
  { href: "/settings", label: "Settings", icon: "settings", match: "/settings" },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setExpanded(window.localStorage.getItem("artflow:sidebar") === "expanded");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .profile()
      .then((res) => {
        if (active) setProfile(res.profile);
      })
      .catch((err: unknown) => {
        const status = (err as { status?: number } | null)?.status;
        if (active && status === 401) {
          router.replace("/login");
          return;
        }
        if (active && err instanceof Error) setLoadError(err.message);
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleExpanded = useCallback(() => {
    setExpanded((value) => {
      const next = !value;
      try {
        window.localStorage.setItem("artflow:sidebar", next ? "expanded" : "collapsed");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await supabaseBrowser().auth.signOut();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }, [router]);

  const displayName = profile?.display_name?.trim() || profile?.email?.split("@")[0] || "Studio member";
  const initials = useMemo(
    () =>
      displayName
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? "")
        .join("") || "AF",
    [displayName],
  );

  const navItems = NAV.map((item) => {
    const active = pathname === item.match || pathname.startsWith(`${item.match}/`);
    return (
      <Link
        key={item.href}
        href={item.href}
        title={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-2 rounded-md px-2 py-2 transition-colors duration-150",
          active
            ? "bg-primary-container text-on-primary-container"
            : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface",
        )}
      >
        <Icon name={item.icon} filled={active} className="text-[22px] shrink-0" />
        {expanded ? <span className="text-label-lg whitespace-nowrap">{item.label}</span> : null}
      </Link>
    );
  });

  return (
    <div className="flex min-h-screen bg-surface">
      <aside
        className={cn(
          "sticky top-0 z-20 hidden h-screen shrink-0 flex-col justify-between border-r border-outline-variant bg-surface-container-low px-2 py-4 transition-[width] duration-200 lg:flex",
          expanded ? "w-[220px]" : "w-[72px]",
        )}
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between px-1">
            <Link
              href="/dashboard"
              className="flex items-center gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              title="Dashboard"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-container text-on-primary-container">
                <Icon name="auto_awesome" className="text-[20px]" />
              </span>
              {expanded ? (
                <span className="whitespace-nowrap text-title-md text-on-surface">ArtFlow</span>
              ) : null}
            </Link>
            <button
              type="button"
              onClick={toggleExpanded}
              aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
            >
              <Icon
                name={expanded ? "chevron_left" : "chevron_right"}
                className="text-[18px]"
              />
            </button>
          </div>

          <nav aria-label="Primary" className="flex flex-col gap-1">
            {navItems}
          </nav>
        </div>

        <div className="flex flex-col gap-1 border-t border-outline-variant pt-4">
          <Link
            href="/settings"
            title={displayName}
            className="flex items-center gap-2 rounded-md px-1 py-1 transition-colors hover:bg-surface-container"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-high text-label-md text-on-surface">
              {initials}
            </span>
            {expanded ? (
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-label-lg text-on-surface">{displayName}</span>
                <span className="truncate text-body-sm text-on-surface-variant">
                  {profile?.email ?? "Studio workspace"}
                </span>
              </span>
            ) : null}
          </Link>
          <Link
            href="/settings"
            title="Account settings"
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
          >
            <Icon name="manage_accounts" className="text-[20px] shrink-0" />
            {expanded ? (
              <span className="whitespace-nowrap text-label-md">Account settings</span>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            title="Sign out"
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-on-surface-variant transition-colors hover:bg-surface-container hover:text-error disabled:opacity-60"
          >
            <Icon name="logout" className="text-[20px] shrink-0" />
            {expanded ? <span className="whitespace-nowrap text-label-md">Sign out</span> : null}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-4 py-2 lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-primary-container text-on-primary-container">
              <Icon name="auto_awesome" className="text-[18px]" />
            </span>
            <span className="text-title-md text-on-surface">ArtFlow</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-outline-variant bg-surface-container-high text-on-surface"
          >
            <Icon name="menu" className="text-[20px]" />
          </button>
        </header>

        <div className="min-w-0 flex-1">
          {loadError ? (
            <div className="border-b border-warning/40 bg-warning/10 px-4 py-2">
              <div className="mx-auto flex max-w-5xl items-start gap-2 text-body-sm text-warning">
                <Icon name="database" className="mt-0.5 text-[18px]" />
                <span>{loadError}</span>
              </div>
            </div>
          ) : null}
          {children}
        </div>
      </div>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 bg-surface/80 lg:hidden animate-fade-in"
          onClick={(event) => {
            if (event.target === event.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="flex h-full w-64 flex-col justify-between border-r border-outline-variant bg-surface-container-low p-4">
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <span className="text-title-md text-on-surface">ArtFlow Studio</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-on-surface-variant hover:text-on-surface"
                >
                  <Icon name="close" className="text-[20px]" />
                </button>
              </div>
              <nav aria-label="Mobile primary" className="flex flex-col gap-1">
                {NAV.map((item) => {
                  const active = pathname === item.match || pathname.startsWith(`${item.match}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-2 rounded-md px-2 py-2",
                        active
                          ? "bg-primary-container text-on-primary-container"
                          : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface",
                      )}
                    >
                      <Icon name={item.icon} filled={active} className="text-[22px]" />
                      <span className="text-label-lg">{item.label}</span>
                    </Link>
                  );
                })}
                <Link
                  href="/dashboard"
                  className="flex items-center gap-2 rounded-md px-2 py-2 text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                >
                  <Icon name="space_dashboard" className="text-[22px]" />
                  <span className="text-label-lg">Dashboard</span>
                </Link>
              </nav>
            </div>
            <div className="flex flex-col gap-2 border-t border-outline-variant pt-4">
              <span className="text-label-md text-on-surface">{displayName}</span>
              <Link href="/settings" className="py-1 text-label-md text-on-surface-variant">
                Account settings
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="py-1 text-left text-label-md text-error"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
