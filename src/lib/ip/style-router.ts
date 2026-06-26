export interface StyleRouteResult {
  id: string;
  label: string;
  detectedTerms: string[];
  sourceFamily: string;
  safeSubject: string;
  styleDirections: string[];
  avoidTerms: string[];
  riskLevel: 'none' | 'reference' | 'high';
}

interface RouteDefinition {
  id: string;
  label: string;
  terms: string[];
  sourceFamily: string;
  safeSubject: string;
  styleDirections: string[];
  avoidTerms: string[];
}

const ROUTES: RouteDefinition[] = [
  {
    id: 'classic-shonen',
    label: 'Classic Shonen Hero',
    terms: ['goku', 'dragon ball', 'dragonball', 'dbz', 'vegeta', 'trunks', 'akira toriyama', 'toriyama'],
    sourceFamily: 'martial-arts shonen adventure',
    safeSubject:
      'an original shonen martial-arts hero with bold toy proportions, energetic spiked hair silhouette, original training outfit, wrist wraps, and confident battle stance',
    styleDirections: [
      'bold readable shapes',
      'martial-arts fighter silhouette',
      'high-energy spiked hair language without exact character hair',
      'simple iconic costume blocks redesigned into a new outfit',
    ],
    avoidTerms: ['Goku', 'Dragon Ball', 'orange gi', 'turtle symbol', 'capsule logo', 'Saiyan armor', 'exact hair shape'],
  },
  {
    id: 'layered-jrpg',
    label: 'Layered JRPG Hero',
    terms: [
      'sora',
      'kingdom hearts',
      'roxas',
      'riku',
      'tetsuya nomura',
      'nomura',
      'cloud',
      'final fantasy',
      'squall',
    ],
    sourceFamily: 'layered fantasy JRPG adventure',
    safeSubject:
      'an original layered JRPG fantasy courier with spiked hair silhouette, asymmetrical red-and-black adventure jacket, belts, pouches, fingerless gloves, oversized shoes, and an original symbolic staff accessory',
    styleDirections: [
      'layered fantasy streetwear',
      'asymmetrical belts, pouches, and straps',
      'dramatic toy accessory redesigned as an original prop',
      'clean collectible figure silhouette with vinyl-toy proportions',
    ],
    avoidTerms: ['Sora', 'Kingdom Hearts', 'Disney', 'keyblade', 'crown logo', 'exact jacket', 'exact shoes', 'exact face'],
  },
  {
    id: 'manga-hunter',
    label: 'Manga Hunter',
    terms: ['hunter x hunter', 'hxh', 'killua', 'gon', 'kurapika', 'hisoka', 'yoshihiro togashi', 'togashi'],
    sourceFamily: 'manga adventure fighter',
    safeSubject:
      'an original manga adventure fighter with sharp face framing, practical battle outfit, expressive stance, compact supernatural-action energy, and clean toy silhouette',
    styleDirections: [
      'manga adventure fighter silhouette',
      'simple readable outfit forms',
      'expressive stance',
      'supernatural-action energy implied through pose and base design',
    ],
    avoidTerms: ['Hunter x Hunter', 'Killua', 'Gon', 'Nen symbols', 'exact outfit', 'exact hair and face'],
  },
];

export function routeIpSafeStyle(prompt: string): StyleRouteResult {
  const normalized = prompt.toLowerCase();
  for (const route of ROUTES) {
    const detectedTerms = route.terms.filter((term) => normalized.includes(term));
    if (detectedTerms.length > 0) {
      return {
        id: route.id,
        label: route.label,
        detectedTerms,
        sourceFamily: route.sourceFamily,
        safeSubject: route.safeSubject,
        styleDirections: route.styleDirections,
        avoidTerms: route.avoidTerms,
        riskLevel: 'high',
      };
    }
  }

  return {
    id: 'original-collectible',
    label: 'Original Collectible',
    detectedTerms: [],
    sourceFamily: 'original collectible figure',
    safeSubject: prompt.trim(),
    styleDirections: ['original character silhouette', 'toy-like proportions', 'printable display figure design'],
    avoidTerms: ['protected logos', 'exact character likeness', 'brand marks'],
    riskLevel: 'none',
  };
}
