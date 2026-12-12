import 'server-only';

export type Protocol = 'openai' | 'anthropic';

/**
 * gpt-oss models do NOT support reasoning_format; use include_reasoning.
 * The two are mutually exclusive.
 */
export type ReasoningMode = 'include_reasoning' | 'reasoning_format' | 'none';

export interface ChatProviderConfig {
  name: string;
  protocol: Protocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  reasoningMode: ReasoningMode;
  reasoningEffort?: 'low' | 'medium' | 'high';
  supportsStrictJsonSchema: boolean;
  /** Some gateways only accept max_tokens; others only max_completion_tokens. */
  maxTokensParam?: 'max_tokens' | 'max_completion_tokens';
  omitParams?: readonly string[];
  temperature?: number;
  topP?: number;
}

export interface ChatRequest {
  system: string;
  user: string;
  jsonSchema?: { name: string; schema: Record<string, unknown> };
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export class ProviderError extends Error {
  constructor(
    msg: string,
    public status?: number,
    public retryable = false,
    public retryAfterSeconds?: number
  ) {
    super(msg);
  }
}

export async function chat(cfg: ChatProviderConfig, req: ChatRequest) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), req.timeoutMs ?? 45_000);
  try {
    if (cfg.protocol === 'anthropic') {
      throw new ProviderError('Anthropic protocol is not wired for this milestone.', 501);
    }
    return await openaiCompatible(cfg, req, ac.signal);
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      throw new ProviderError(`${cfg.name} timed out`, 504, true);
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function openaiCompatible(cfg: ChatProviderConfig, req: ChatRequest, signal: AbortSignal) {
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: [
      { role: 'system', content: req.system },
      { role: 'user', content: req.user },
    ],
    // Reasoning tokens count against this; 1024 default truncates structured JSON.
    [cfg.maxTokensParam ?? 'max_completion_tokens']: req.maxOutputTokens ?? 4096,
    stream: false,
  };

  if (cfg.temperature !== undefined) body.temperature = cfg.temperature;
  if (cfg.topP !== undefined) body.top_p = cfg.topP;

  if (cfg.reasoningMode === 'include_reasoning') body.include_reasoning = false;
  else if (cfg.reasoningMode === 'reasoning_format') body.reasoning_format = 'hidden';

  if (cfg.reasoningEffort) body.reasoning_effort = cfg.reasoningEffort;

  if (req.jsonSchema) {
    body.response_format = cfg.supportsStrictJsonSchema
      ? {
          type: 'json_schema',
          json_schema: { name: req.jsonSchema.name, strict: true, schema: req.jsonSchema.schema },
        }
      : { type: 'json_object' };
  }

  for (const k of cfg.omitParams ?? []) delete body[k];

  const res = await fetch(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 500);
    const retryAfter = Number(res.headers.get('retry-after')) || undefined;
    throw new ProviderError(
      `${cfg.name} HTTP ${res.status}: ${detail}`,
      res.status,
      res.status === 429 || res.status >= 500,
      retryAfter
    );
  }

  const json = (await res.json()) as {
    choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
  };
  const choice = json.choices?.[0];
  if (choice?.finish_reason === 'length') {
    throw new ProviderError(`${cfg.name} output truncated — raise max output tokens`, 502, true);
  }

  const text = choice?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    throw new ProviderError(`${cfg.name} returned an empty completion`, 502, true);
  }

  return { text, engine: `${cfg.name}:${cfg.model}` };
}
