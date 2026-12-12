import 'server-only';
import { env } from '@/lib/env';
import { ProviderError, type ChatProviderConfig } from './client';

export function groqConfig(model: string): ChatProviderConfig {
  const apiKey = env.LLM_API_KEY;
  if (!apiKey) {
    throw new ProviderError('LLM_API_KEY is not configured in server environment.', 500, false);
  }

  // Agnes chat is dramatically faster without reasoning params / max_completion_tokens
  // (81s vs 1s in testing) and uses max_tokens instead.
  const isAgnes =
    env.LLM_PROVIDER === 'agnes' || env.LLM_BASE_URL.includes('agnes-ai');

  return {
    name: env.LLM_PROVIDER,
    protocol: 'openai',
    baseUrl: env.LLM_BASE_URL,
    apiKey,
    model,
    reasoningMode: isAgnes ? 'none' : 'include_reasoning',
    reasoningEffort: isAgnes ? undefined : 'low',
    supportsStrictJsonSchema: true,
    maxTokensParam: isAgnes ? 'max_tokens' : 'max_completion_tokens',
    omitParams: [],
    temperature: 0.6,
    topP: 0.95,
  };
}

export const groqChain = () => {
  const primary = groqConfig(env.LLM_MODEL);
  if (env.LLM_FALLBACK_MODEL === env.LLM_MODEL) return [primary];
  return [primary, groqConfig(env.LLM_FALLBACK_MODEL)];
};
