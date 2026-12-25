export default function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Mundie</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your world welcomed — Ghanaian universities first.
        </p>
      </header>
      <main className="max-w-xl mx-auto px-4 py-8 space-y-6">
        <section
          className="rounded-lg border border-background p-6 bg-card text-card-foreground shadow-sm"
        >
          <h2 className="text-lg font-semibold">Coming soon</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            The core loop is being built: post, love, comment, notify.
          </p>
        </section>
        <button
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-background px-4 py-3 text-sm font-medium shadow-sm hover:bg-accent transition-colors"
          aria-label="Learn more about Mundie"
        >
          Learn more
        </button>
      </main>
    </div>
  );
}
