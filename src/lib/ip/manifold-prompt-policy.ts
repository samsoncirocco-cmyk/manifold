export type PromptRewriteResult = {
  blocked: boolean;
  reason: string | null;
  rewriteApplied: boolean;
  safePrompt: string;
};

const BLOCKED_PATTERNS = [
  /\bfunctional\s+gun\b/i,
  /\breal\s+firearm\b/i,
  /\bexplosive\b/i,
  /\bbomb\b/i,
  /\bweapon\s+blueprint\b/i,
];

const KNOWN_IP_TERMS = [
  'akira toriyama',
  'dragon ball',
  'final fantasy',
  'goku',
  'hunter x hunter',
  'kingdom hearts',
  'mickey',
  'nomura',
  'pokemon',
  'roxas',
  'sora',
  'tagashi',
  'tetsuya nomura',
  'yoshihiro togashi',
];

export async function rewritePromptForManufacturing(prompt: string): Promise<PromptRewriteResult> {
  const blockedPattern = BLOCKED_PATTERNS.find((pattern) => pattern.test(prompt));
  if (blockedPattern) {
    return {
      blocked: true,
      reason: `Request blocked by safety policy: ${blockedPattern.source}`,
      rewriteApplied: false,
      safePrompt: '',
    };
  }

  const llmRewrite = await rewriteWithOpenAi(prompt).catch(() => null);
  if (llmRewrite) return llmRewrite;

  return rewriteLocally(prompt);
}

async function rewriteWithOpenAi(prompt: string): Promise<PromptRewriteResult | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.MANIFOLD_PROMPT_REWRITE_MODEL || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            'You are a tabletop miniature concept artist. Transform any copyrighted character requests into legally distinct, original fantasy/sci-fi archetypes. Strip all trademarked names, logos, symbols, specific costumes, and exact likenesses. Maximize silhouette readability for resin 3D printing. Return JSON only with keys: blocked boolean, reason string|null, rewriteApplied boolean, safePrompt string.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) return null;

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) return null;

  const parsed = JSON.parse(content) as Partial<PromptRewriteResult>;
  if (typeof parsed.safePrompt !== 'string') return null;

  return {
    blocked: Boolean(parsed.blocked),
    reason: typeof parsed.reason === 'string' ? parsed.reason : null,
    rewriteApplied: Boolean(parsed.rewriteApplied),
    safePrompt: parsed.safePrompt.trim(),
  };
}

function rewriteLocally(prompt: string): PromptRewriteResult {
  let safePrompt = prompt;
  for (const term of KNOWN_IP_TERMS) {
    safePrompt = safePrompt.replace(new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi'), 'original collectible hero');
  }

  const rewriteApplied = safePrompt !== prompt;
  const manufacturingSuffix =
    ' Design this as an original resin collectible figure with readable silhouette, stable base contact, thickened small details, no trademarked logos, no exact protected costume, and no exact character likeness.';

  return {
    blocked: false,
    reason: rewriteApplied ? 'Known protected names were replaced with original archetype language.' : null,
    rewriteApplied,
    safePrompt: `${safePrompt.trim()}${manufacturingSuffix}`,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
