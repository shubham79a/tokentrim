# Model Quality Tiers

TokenTrim maps every model into one of three quality tiers (`frontier`, `mid`, `budget`) **per task type**. Recommendations never downgrade a workload below the user's selected quality requirement:
- **`must stay frontier`** -> only `frontier`-tier models for that task type
- **`good enough is fine`** -> `frontier` or `mid`-tier models for that task type
- **`cheapest that works`** -> `frontier`, `mid`, or `budget`-tier models for that task type

---

## Task-Specific Tier Matrix

### 1. Chat (`chat`)
- **Frontier:** `gpt-4o`, `claude-opus-5-5`, `claude-sonnet-5-5`, `gemini-3.1-pro`, `mistral-large-4`
  - *Source:* Chatbot Arena (LMSYS) & provider flagship benchmarks — https://lmarena.ai/
- **Mid:** `o3-mini`, `gemini-3.5-flash`, `mistral-large-3`, `deepseek-v4-pro`, `llama-3.3-70b-versatile`
  - *Source:* LMSYS Chatbot Arena & Artificial Analysis quality index — https://artificialanalysis.ai/
- **Budget:** `gpt-4o-mini`, `claude-haiku-5-5`, `gemini-3.1-flash-lite`, `mistral-small-4`, `deepseek-v4-flash`, `llama-4-scout-17b`, `llama-3.1-8b-instant`
  - *Source:* Provider model cards for high-throughput conversational assistants — https://platform.openai.com/docs/models

### 2. Classification & Extraction (`classification`)
- **Frontier:** `gpt-4o`, `claude-sonnet-5-5`, `gemini-3.1-pro`
  - *Source:* Structured JSON & schema adherence evals — https://docs.anthropic.com/en/docs/about-claude/models
- **Mid:** `gpt-4o-mini`, `claude-haiku-5-5`, `gemini-3.5-flash`, `mistral-large-3`, `deepseek-v4-pro`
  - *Judgment note:* Small/mid models (`gpt-4o-mini`, `claude-haiku-5-5`) reliably match frontier accuracy on fixed-schema classification/extraction when given few-shot examples, so we promote them to `mid` for this task.
- **Budget:** `gemini-3.1-flash-lite`, `mistral-small-4`, `deepseek-v4-flash`, `llama-4-scout-17b`, `llama-3.1-8b-instant`
  - *Source:* Groq & Google structured output benchmarks — https://console.groq.com/docs/models

### 3. Summarisation (`summarisation`)
- **Frontier:** `claude-opus-5-5`, `claude-sonnet-5-5`, `gpt-4o`, `gemini-3.1-pro`
  - *Source:* Long-context needle-in-a-haystack & faithfulness evals — https://ai.google.dev/gemini-api/docs/models
- **Mid:** `gemini-3.5-flash`, `mistral-large-4`, `mistral-large-3`, `deepseek-v4-pro`, `llama-3.3-70b-versatile`, `claude-haiku-5-5`, `gpt-4o-mini`
  - *Judgment note:* `gemini-3.5-flash` and `claude-haiku-5-5` handle standard document summarisation cleanly unless dense legal/medical nuance requires frontier.
- **Budget:** `gemini-3.1-flash-lite`, `mistral-small-4`, `deepseek-v4-flash`, `llama-4-scout-17b`, `llama-3.1-8b-instant`
  - *Source:* Artificial Analysis speed/cost-efficiency tier — https://artificialanalysis.ai/

### 4. Code Generation (`code`)
- **Frontier:** `claude-opus-5-5`, `claude-sonnet-5-5`, `gpt-4o`, `gemini-3.1-pro`, `deepseek-v4-pro`
  - *Source:* SWE-bench Verified & LiveCodeBench — https://www.swebench.com/
  - *Judgment note:* `deepseek-v4-pro` is placed in `frontier` for code generation due to strong coding benchmarks relative to its cost.
- **Mid:** `o3-mini`, `gemini-3.5-flash`, `mistral-large-4`, `llama-3.3-70b-versatile`, `deepseek-v4-flash`
  - *Source:* LiveCodeBench & HumanEval+ — https://livecodebench.github.io/
- **Budget:** `gpt-4o-mini`, `claude-haiku-5-5`, `gemini-3.1-flash-lite`, `mistral-small-4`, `llama-4-scout-17b`, `llama-3.1-8b-instant`
  - *Judgment note:* Budget models are only recommended for code when the user explicitly selects `cheapest that works` (e.g., boilerplate/autocomplete).

### 5. RAG & Q&A (`rag`)
- **Frontier:** `claude-opus-5-5`, `claude-sonnet-5-5`, `gpt-4o`, `gemini-3.1-pro`
  - *Source:* FRAMES & RAGAS faithfulness benchmarks — https://ai.google.dev/gemini-api/docs/models
- **Mid:** `gemini-3.5-flash`, `gpt-4o-mini`, `claude-haiku-5-5`, `mistral-large-3`, `deepseek-v4-pro`, `llama-3.3-70b-versatile`
  - *Judgment note:* Grounded RAG relies more on retrieval quality than raw parametric knowledge, making mid-tier models safe for most Q&A.
- **Budget:** `gemini-3.1-flash-lite`, `mistral-small-4`, `deepseek-v4-flash`, `llama-4-scout-17b`, `llama-3.1-8b-instant`
  - *Source:* Provider model docs — https://mistral.ai/technology/

### 6. Agentic & Multi-Step (`agentic`)
- **Frontier:** `claude-opus-5-5`, `claude-sonnet-5-5`, `gpt-4o`, `gemini-3.1-pro`, `o3-mini`
  - *Source:* Tool-use & multi-step planning benchmarks (BFCL / Tau-bench) — https://gorilla.cs.berkeley.edu/leaderboard.html
  - *Judgment note:* `llama-3.1-8b-instant` and ultra-small models are intentionally excluded from `frontier` and `mid` for agentic tasks because tool-call compounding errors degrade multi-step reliability.
- **Mid:** `mistral-large-4`, `deepseek-v4-pro`, `gemini-3.5-flash`, `llama-3.3-70b-versatile`
  - *Source:* Berkeley Function Calling Leaderboard (BFCL) — https://gorilla.cs.berkeley.edu/leaderboard.html
- **Budget:** `gpt-4o-mini`, `claude-haiku-5-5`, `gemini-3.1-flash-lite`, `mistral-small-4`, `deepseek-v4-flash`, `llama-4-scout-17b`
  - *Note:* `llama-3.1-8b-instant` is excluded from `agentic` recommendations altogether due to multi-step tool-calling failure rates.
