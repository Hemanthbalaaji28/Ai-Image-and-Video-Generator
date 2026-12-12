export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <span
        role="status"
        aria-label="Loading"
        className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent"
      />
    </div>
  );
}
