export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">TIPTOE API</h1>
      <p className="text-zinc-600">
        This server holds the TIPTOE admin panel&apos;s data. It has no screens of its own: open the admin panel to
        manage the store.
      </p>
      <p className="text-zinc-600">
        Status check: <a className="text-blue-600 underline" href="/api/health">/api/health</a>
      </p>
    </main>
  );
}
