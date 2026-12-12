import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export function AuthFrame({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface p-6">
      <div className="flex w-full max-w-md flex-col gap-6 rounded-lg border border-outline-variant bg-surface-container p-8 animate-rise">
        <header className="flex flex-col items-center gap-2 text-center">
          <Link
            href="/login"
            className="flex h-12 w-12 items-center justify-center rounded-md bg-primary-container text-on-primary-container"
            aria-label="ArtFlow Studio"
          >
            <Icon name="auto_awesome" className="text-[22px]" />
          </Link>
          <h1 className="text-headline-lg text-on-surface">{title}</h1>
          <p className="text-body-md text-on-surface-variant">{subtitle}</p>
        </header>

        {children}

        {footer ? <footer className="text-center">{footer}</footer> : null}
      </div>
    </main>
  );
}
