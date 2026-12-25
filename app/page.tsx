export default function Home() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-background text-foreground">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-4 sm:items-start sm:text-left">
        <div className="flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
          <h1 className="text-3xl font-semibold leading-10 tracking-tight">
            Welcome to Mundie
          </h1>
          <p className="max-w-md text-lg leading-8 text-muted-foreground">
            A social media platform for students and creators.
          </p>
        </div>
      </main>
    </div>
  );
}
