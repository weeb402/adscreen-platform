export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-950">
      <div className="flex flex-col items-center gap-3 text-neutral-400">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-700 border-t-red-500" />
        <p className="text-xs font-bold uppercase tracking-[0.2em]">Loading AdScreen…</p>
      </div>
    </div>
  );
}
