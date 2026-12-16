import { WorkloadBuilder } from "@/components/WorkloadBuilder";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <header className="mb-10 space-y-4">
        <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          Powered by Meterline
        </span>
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
          Trim your LLM API bill without losing quality.
        </h1>
        <p className="max-w-2xl text-base text-slate-300 sm:text-lg">
          Audit your LLM workloads across 6 providers using deterministic
          pricing math—model tiering, prompt caching, batching, and smart
          routing.
        </p>
      </header>

      <WorkloadBuilder />
    </main>
  );
}
