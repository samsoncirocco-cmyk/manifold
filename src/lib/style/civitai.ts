export interface StyleSearchInput {
  prompt: string;
  references?: string[];
}

export interface StyleCandidate {
  id: string;
  name: string;
  creator: string;
  modelUrl: string;
  loraPath?: string;
  previewImageUrl?: string;
  baseModel?: string;
  trainedWords: string[];
  tags: string[];
  downloadCount: number;
  thumbsUpCount: number;
  allowCommercialUse?: string;
  licenseRisk: 'low' | 'review' | 'blocked';
  blockedReasons: string[];
  matchReason: string;
  promptAddon: string;
}

interface CivitaiModel {
  id: number;
  name?: string;
  allowCommercialUse?: string | string[];
  availability?: string;
  creator?: { username?: string };
  modelVersions?: Array<{
    id?: number;
    baseModel?: string;
    images?: Array<{ url?: string; nsfw?: boolean; type?: string }>;
    trainedWords?: string[];
  }>;
  nsfw?: boolean;
  poi?: boolean;
  stats?: {
    downloadCount?: number;
    thumbsUpCount?: number;
  };
  tags?: string[];
  type?: string;
}

interface CivitaiResponse {
  items?: CivitaiModel[];
}

const BLOCKED_TERMS = [
  'sora',
  'roxas',
  'kingdom hearts',
  'disney',
  'marvel',
  'nintendo',
  'pokemon',
  'celebrity',
  'real person',
  'actor',
];

const SAFE_FALLBACKS: StyleCandidate[] = [
  {
    id: 'fallback-vinyl-toy',
    name: 'Vinyl Collectible Toy Style',
    creator: 'BuildForge safe fallback',
    modelUrl: 'https://civitai.com/models/389149',
    loraPath: 'https://civitai.com/api/download/models/434227',
    baseModel: 'SDXL',
    trainedWords: ['vinyl toy', '3d render', 'collectible figure'],
    tags: ['style', 'toy', 'collectible'],
    downloadCount: 0,
    thumbsUpCount: 0,
    allowCommercialUse: 'Unknown',
    licenseRisk: 'review',
    blockedReasons: ['Fallback style requires manual model/license selection before commercial use.'],
    matchReason: 'General vinyl toy proportions and smooth collectible finish.',
    promptAddon: 'vinyl collectible toy style, smooth stylized proportions, clean display figure silhouette',
  },
  {
    id: 'fallback-resin-garage-kit',
    name: 'Painted Resin Figure Style',
    creator: 'BuildForge safe fallback',
    modelUrl: 'https://civitai.com',
    baseModel: 'SDXL',
    trainedWords: ['painted resin figure', 'garage kit', 'display statue'],
    tags: ['style', 'figure', 'resin'],
    downloadCount: 0,
    thumbsUpCount: 0,
    allowCommercialUse: 'Unknown',
    licenseRisk: 'review',
    blockedReasons: ['Fallback style requires manual model/license selection before commercial use.'],
    matchReason: 'Good for crisp paint-ready statue-style collectibles.',
    promptAddon: 'painted resin garage kit style, crisp sculpted forms, display statue finish',
  },
];

export async function findCivitaiStyleCandidates(input: StyleSearchInput): Promise<StyleCandidate[]> {
  const queries = Array.from(
    new Set([
      buildSafeStyleQuery(input.prompt),
      'vinyl toy collectible figure',
      '3d render toy style',
      'resin figure style',
    ])
  );

  const allCandidates: StyleCandidate[] = [];
  for (const query of queries) {
    const candidates = await searchCivitaiQuery(query);
    allCandidates.push(...candidates);
    if (allCandidates.length >= 6) break;
  }

  const uniqueCandidates = dedupeCandidates(allCandidates)
    .filter((candidate) => candidate.loraPath)
    .sort((a, b) => scoreStyleCandidate(b) - scoreStyleCandidate(a))
    .slice(0, 6);

  return uniqueCandidates.length > 0 ? uniqueCandidates : SAFE_FALLBACKS;
}

async function searchCivitaiQuery(query: string): Promise<StyleCandidate[]> {
  const url = new URL('https://civitai.com/api/v1/models');
  url.searchParams.set('types', 'LORA');
  url.searchParams.set('query', query);
  url.searchParams.set('limit', '20');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const response = await fetch(url, {
      headers: {
        accept: 'application/json',
        'user-agent': 'BuildForge-MVP/0.1',
      },
      signal: controller.signal,
    });
    if (!response.ok) return [];

    const payload = (await response.json()) as CivitaiResponse;
    return (payload.items || [])
      .map((model) => toStyleCandidate(model, query))
      .filter((candidate): candidate is StyleCandidate => Boolean(candidate))
      .filter((candidate) => candidate.licenseRisk !== 'blocked');
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function dedupeCandidates(candidates: StyleCandidate[]): StyleCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    if (seen.has(candidate.id)) return false;
    seen.add(candidate.id);
    return true;
  });
}

function toStyleCandidate(model: CivitaiModel, query: string): StyleCandidate | null {
  if (model.type !== 'LORA') return null;
  if (model.nsfw || model.poi || model.availability !== 'Public') return null;

  const version = model.modelVersions?.[0];
  const name = model.name || 'Untitled LoRA';
  const tags = model.tags || [];
  const trainedWords = version?.trainedWords || [];
  const commercialUse = Array.isArray(model.allowCommercialUse)
    ? model.allowCommercialUse.join(', ')
    : model.allowCommercialUse;
  const blockedReasons = getBlockedReasons(name, tags, trainedWords, commercialUse);
  const licenseRisk = getLicenseRisk(blockedReasons, commercialUse);
  if (licenseRisk === 'blocked') return null;

  const styleWords = [...trainedWords, ...tags]
    .filter(Boolean)
    .filter((word) => !hasBlockedTerm(word))
    .slice(0, 5);

  return {
    id: String(model.id),
    name,
    creator: model.creator?.username || 'unknown',
    modelUrl: `https://civitai.com/models/${model.id}`,
    loraPath: version?.id ? `https://civitai.com/api/download/models/${version.id}` : undefined,
    previewImageUrl: version?.images?.find((image) => !image.nsfw && image.url)?.url,
    baseModel: version?.baseModel,
    trainedWords,
    tags,
    downloadCount: model.stats?.downloadCount || 0,
    thumbsUpCount: model.stats?.thumbsUpCount || 0,
    allowCommercialUse: commercialUse,
    licenseRisk,
    blockedReasons,
    matchReason: `Matched safe style search: "${query}". Use only as a style reference, not character likeness.`,
    promptAddon:
      styleWords.length > 0
        ? `${styleWords.join(', ')}, original collectible figure, no protected character likeness`
        : 'original collectible figure style, no protected character likeness',
  };
}

function buildSafeStyleQuery(prompt: string): string {
  const normalized = prompt.toLowerCase();
  if (normalized.includes('vinyl') || normalized.includes('toy')) {
    return 'vinyl toy collectible figure';
  }
  if (normalized.includes('collectible') || normalized.includes('figure')) {
    return 'vinyl toy collectible figure';
  }
  if (normalized.includes('anime')) {
    return 'anime collectible figure style';
  }
  if (normalized.includes('resin') || normalized.includes('paint')) {
    return 'painted resin figure style';
  }
  return 'collectible figure toy style';
}

function getBlockedReasons(
  name: string,
  tags: string[],
  trainedWords: string[],
  commercialUse?: string
): string[] {
  const values = [name, ...tags, ...trainedWords].join(' ').toLowerCase();
  const reasons: string[] = [];
  if (hasBlockedTerm(values)) reasons.push('Appears to target protected IP, a brand, or a real person.');
  if (/\b(outfit|dress|skirt|shirt|corset|clothing|lingerie)\b/.test(values)) {
    reasons.push('Looks like a clothing LoRA rather than a broad figure/toy style.');
  }
  if (/\b(sticker|record cover|album cover|poster|font|logo)\b/.test(values)) {
    reasons.push('Looks like a graphic design LoRA rather than a broad figure/toy style.');
  }
  if (!commercialUse || commercialUse.toLowerCase() === 'none') {
    reasons.push('Commercial use is missing or not allowed.');
  }
  return reasons;
}

function getLicenseRisk(blockedReasons: string[], commercialUse?: string): StyleCandidate['licenseRisk'] {
  if (blockedReasons.some((reason) => reason.includes('protected IP'))) return 'blocked';
  if (blockedReasons.some((reason) => reason.includes('clothing LoRA'))) return 'blocked';
  if (blockedReasons.some((reason) => reason.includes('graphic design LoRA'))) return 'blocked';
  if (!commercialUse || commercialUse.toLowerCase() === 'none') return 'review';
  if (blockedReasons.length > 0) return 'review';
  return 'low';
}

function hasBlockedTerm(value: string): boolean {
  const normalized = value.toLowerCase();
  return BLOCKED_TERMS.some((term) => normalized.includes(term));
}

function scoreStyleCandidate(candidate: StyleCandidate): number {
  const values = [
    candidate.name,
    candidate.tags.join(' '),
    candidate.trainedWords.join(' '),
    candidate.promptAddon,
  ].join(' ').toLowerCase();
  let score = candidate.thumbsUpCount * 3 + Math.min(candidate.downloadCount, 5000) / 100;
  for (const term of ['vinyl', 'toy', 'figure', 'collectible', '3d', 'render', 'resin', 'style']) {
    if (values.includes(term)) score += 40;
  }
  return score;
}
