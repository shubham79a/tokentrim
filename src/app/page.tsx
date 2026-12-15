export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <div className="space-y-4">
        <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          Powered by Meterline
        </span>
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          Trim your LLM API bill without losing quality.
        </h1>
        <p className="max-w-2xl text-lg text-slate-300">
          TokenTrim audits your LLM workloads across 6+ providers using deterministic
          pricing math—showing exact savings from model tiering, prompt caching,
          batching, and smart routing.
        </p>
      </div>
    </main>
  );
}
