import {
  BuildPacketV0,
  BuildProject,
  FabricationMethod,
  FigureSpec,
  GenerationProviderId,
  ObjectCategory,
  ProjectIntake,
  ProjectReference,
} from '@/types/build-packet';
import { routeIpSafeStyle } from '@/lib/ip/style-router';

export interface BuildForgeProject {
  id: string;
  name: string;
  status: BuildProject['status'];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  tags: string[];
  intake: ProjectIntake;
  references: ProjectReference[];
  packet: BuildPacketV0;
}

export interface ProjectDraftInput {
  name: string;
  rawPrompt: string;
  category?: ObjectCategory;
  designStyle?: string;
  targetUseCase?: string;
  fabricationMethod?: FabricationMethod;
  materialPreference?: string;
  budgetUsd?: number;
  complexity?: ProjectIntake['complexity'];
  generationProvider?: GenerationProviderId;
  figureScale?: FigureSpec['scale'];
  figurePose?: string;
  figureAccessories?: string;
  figureBaseStyle?: string;
  figureFinishStyle?: string;
  figureArticulation?: FigureSpec['articulation'];
  originalityDirection?: string;
  ipOverrideAccepted?: boolean;
  notes?: string;
  tags?: string[];
}

export interface ReferenceDraftInput {
  type: ProjectReference['type'];
  source: ProjectReference['source'];
  sourceUrl?: string;
  sourceTitle?: string;
  sourceDescription?: string;
  imageUrl?: string;
  modelUrl?: string;
  modelFormat?: ProjectReference['modelFormat'];
  fileName?: string;
  fileSizeBytes?: number;
}

export const LOCAL_USER_ID = 'anonymous-local-user';
export const DEMO_MODEL_URL = '/demo-assets/meshy-generated-character-figure-sample.stl';
export const DEMO_MODEL_SIZE_BYTES = 23731284;
export const DEMO_MODEL_TRIANGLE_COUNT = 474624;

export function createProject(input: ProjectDraftInput): BuildForgeProject {
  const now = new Date().toISOString();
  const id = createId();
  const styleRoute = routeIpSafeStyle(input.rawPrompt);
  const intake: ProjectIntake = {
    rawPrompt: input.rawPrompt.trim(),
    category: input.category || 'figurine',
    designStyle: cleanOptional(input.designStyle),
    targetUseCase: cleanOptional(input.targetUseCase),
    fabricationMethod: input.fabricationMethod || 'sla',
    materialPreference: cleanOptional(input.materialPreference),
    budgetUsd: input.budgetUsd,
    complexity: input.complexity || 'moderate',
    generationProvider: input.generationProvider || 'demo',
    figureSpec: createFigureSpec(input),
    styleRoute,
    ipOverride: createIpOverride(input.ipOverrideAccepted, now),
    notes: cleanOptional(input.notes),
  };

  const project: BuildProject = {
    id,
    name: input.name.trim(),
    status: 'intake',
    createdAt: now,
    updatedAt: now,
    createdBy: LOCAL_USER_ID,
    tags: input.tags?.filter(Boolean) || [],
  };

  return {
    ...project,
    intake,
    references: [],
    packet: createDraftPacket(project, intake, []),
  };
}

export function updateProject(
  existing: BuildForgeProject,
  input: ProjectDraftInput
): BuildForgeProject {
  const updatedProject: BuildProject = {
    id: existing.id,
    name: input.name.trim(),
    status: existing.status,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
    createdBy: existing.createdBy,
    tags: input.tags?.filter(Boolean) || existing.tags,
  };
  const styleRoute = routeIpSafeStyle(input.rawPrompt);

  const intake: ProjectIntake = {
    rawPrompt: input.rawPrompt.trim(),
    category: input.category || existing.intake.category || 'figurine',
    designStyle: cleanOptional(input.designStyle),
    targetUseCase: cleanOptional(input.targetUseCase),
    fabricationMethod: input.fabricationMethod || existing.intake.fabricationMethod || 'sla',
    materialPreference: cleanOptional(input.materialPreference),
    budgetUsd: input.budgetUsd,
    complexity: input.complexity || existing.intake.complexity || 'moderate',
    generationProvider: input.generationProvider || existing.intake.generationProvider || 'demo',
    figureSpec: createFigureSpec(input, existing.intake.figureSpec),
    styleRoute,
    ipOverride: createIpOverride(input.ipOverrideAccepted, new Date().toISOString()),
    notes: cleanOptional(input.notes),
  };

  return {
    ...updatedProject,
    intake,
    references: existing.references,
    packet: createDraftPacket(updatedProject, intake, existing.references),
  };
}

export function addReferenceToProject(
  existing: BuildForgeProject,
  input: ReferenceDraftInput
): BuildForgeProject {
  const reference = createReference(input);
  const updatedProject: BuildProject = {
    id: existing.id,
    name: existing.name,
    status: existing.status,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
    createdBy: existing.createdBy,
    tags: existing.tags,
  };
  const references = [reference, ...existing.references];

  return {
    ...updatedProject,
    intake: existing.intake,
    references,
    packet: createDraftPacket(updatedProject, existing.intake, references),
  };
}

export function validateProjectInput(input: ProjectDraftInput): string[] {
  const errors: string[] = [];
  if (!input.name?.trim()) errors.push('Project name is required.');
  if (!input.rawPrompt?.trim()) errors.push('Build description is required.');
  if (input.budgetUsd !== undefined && input.budgetUsd < 0) {
    errors.push('Budget cannot be negative.');
  }
  return errors;
}

export function validateReferenceInput(input: ReferenceDraftInput): string[] {
  const errors: string[] = [];
  if (!input.type) errors.push('Reference type is required.');
  if (!input.source) errors.push('Reference source is required.');
  if (input.source === 'url' && !input.sourceUrl?.trim()) {
    errors.push('Reference URL is required.');
  }
  if (input.source === 'upload' && !input.sourceTitle?.trim() && !input.fileName?.trim()) {
    errors.push('Upload reference needs a file name.');
  }
  return errors;
}

export function createDraftPacket(
  project: BuildProject,
  intake: ProjectIntake,
  references: ProjectReference[]
): BuildPacketV0 {
  const checkedAt = new Date().toISOString();
  const figure = intake.figureSpec;
  const style = figure?.finishStyle || intake.designStyle || 'premium collectible figure finish';
  const method = intake.fabricationMethod || 'sla';
  const provider = intake.generationProvider || 'demo';
  const figurePrompt = createFigureGenerationPrompt(intake);

  return {
    schemaVersion: 'build-packet.v0',
    project,
    intake,
    references,
    ipSafetyRewrite: {
      rewriteApplied: true,
      originalPrompt: intake.rawPrompt,
      rewrittenPrompt: figurePrompt,
      changes: figure
        ? [
            {
              type: 'other',
              description: 'Converted the request into an original collectible-figure brief.',
              originalFragment: intake.rawPrompt,
              replacementFragment: figurePrompt,
            },
          ]
        : [],
      blocked: false,
    },
    enhancedSpec: {
      generationPrompt: figurePrompt,
      negativePrompt:
        'No protected logos, no exact copyrighted character likeness, no brand marks, no fragile needle-thin parts.',
      designSpec: {
        category: 'figurine',
        style,
        formDescription: figurePrompt,
        keyFeatures: [
          'Original character silhouette',
          'Readable pose from all sides',
          'Separate accessory-friendly details',
          'Display base with stable footprint',
          'Printer-friendly hair, fabric, and armor thickness',
        ],
        aestheticNotes: style,
        scaleGuidance: getScaleGuidance(figure?.scale),
      },
      materialsSpec: {
        recommendedMaterial: intake.materialPreference || 'SLA resin',
        alternativeMaterials: ['PLA filament for larger prototypes', 'ABS-like resin for durability'],
        materialConstraints: [
          'Avoid brittle thin fingers, hair spikes, weapon tips, and unsupported cloth edges.',
          'Treat product references as inspiration only; do not reproduce protected characters or logos.',
        ],
      },
      fabricationSpec: {
        recommendedMethod: method,
        alternativeMethods: method === 'sla' ? ['fdm'] : ['sla'],
        layerHeightMm: method === 'sla' ? 0.05 : 0.12,
        infillPercentage: method === 'fdm' ? 15 : undefined,
        supportsRequired: true,
        supportType: 'tree',
        postProcessingNotes: [
          'Split figure, base, and large accessories before printing when overhangs or paint access require it.',
          'Wet sand or clean support contact points before primer.',
          'Prime, paint, then seal after the parts test-fit cleanly.',
        ],
      },
      councilMembers: ['figure-intake', 'originality-guard', 'printability-placeholder'],
      providerId: provider,
      providerModel:
        provider === 'tencent'
          ? 'Tencent Hunyuan 3D Rapid'
          : provider === 'meshy'
            ? 'meshy-pending-api-access'
            : 'BuildForge local figure STL',
      enhancedAt: checkedAt,
      enhancementVersion: 'mvp-local-v0',
    },
    generatedArtifacts: [
      {
        id: `artifact-${project.id}-demo-stl`,
        projectId: project.id,
        versionId: 'demo-v0',
        provider: 'demo',
        providerJobId: `demo-${project.id}`,
        modelUrl: DEMO_MODEL_URL,
        modelFormat: 'stl',
        previewUrl: DEMO_MODEL_URL,
        meshInfo: {
          triangleCount: DEMO_MODEL_TRIANGLE_COUNT,
          fileSizeBytes: DEMO_MODEL_SIZE_BYTES,
          boundingBox: {
            min: { x: 0, y: 0, z: 0 },
            max: { x: 962.7855, y: 1148.989, z: 1899.484 },
            size: { x: 962.7855, y: 1148.989, z: 1899.484 },
          },
          detectedUnit: 'mm',
          isWatertight: undefined,
          hasNonManifoldEdges: undefined,
        },
        isPrimary: true,
        generatedAt: checkedAt,
        generationPrompt: figurePrompt,
        generationParams: {
          mode: provider,
          lifecycle: ['queued', 'generated', 'printability-check'],
          source:
            provider === 'meshy'
              ? 'Meshy provider switch selected; demo STL used until API credentials are configured.'
              : provider === 'tencent'
                ? 'Tencent Hunyuan selected; demo STL used until the Hunyuan job returns a model.'
              : 'Initial sample STL. Press Create preview to generate a unique local figure STL.',
        },
        generationDurationMs: 0,
        costCents: 0,
        printabilityPassed: false,
      },
    ],
    materials: [
      {
        id: 'mat-pla',
        name: intake.materialPreference || 'SLA resin',
        category: method === 'sla' ? 'resin' : 'filament',
        quantity: method === 'sla' ? 120 : 150,
        unit: method === 'sla' ? 'milliliters' : 'grams',
        estimatedCostUsd: method === 'sla' ? 7.5 : 4.5,
        notes: 'Figure-mode placeholder estimate until a generated model is measured.',
      },
      {
        id: 'mat-primer-paint',
        name: 'Primer and acrylic paint set',
        category: 'finish',
        quantity: 1,
        unit: 'pieces',
        estimatedCostUsd: 6,
        notes: 'Optional finishing allowance for a display-ready figure.',
      },
    ],
    assemblySteps: [
      {
        stepNumber: 1,
        title: 'Originalize the figure concept',
        description: 'Confirm the figure uses a new character silhouette, changed costume language, and no protected logos or exact likeness.',
        durationMinutes: 10,
      },
      {
        stepNumber: 2,
        title: 'Generate figure blockout',
        description: 'Create a first-pass figure mesh with pose, base, accessories, and printable thickness constraints.',
        durationMinutes: 20,
      },
      {
        stepNumber: 3,
        title: 'Prepare parts for printing',
        description: 'Review supports, split large accessories if needed, and check the base contact patch before export.',
        durationMinutes: 20,
      },
    ],
    fabrication: {
      method,
      maxBuildVolumeMm: method === 'sla' ? { x: 143, y: 89, z: 175 } : { x: 220, y: 220, z: 250 },
      fitsInSinglePrint: true,
      supportMaterialRequired: true,
      recommendedOrientation: 'Angle the figure 25-35 degrees where possible and keep the base separate for cleaner support removal.',
      notes: [
        'Figure mode assumes a desktop resin printer by default for sharper face, costume, and accessory detail.',
        'Tall figures may need a split base or separate accessory parts.',
      ],
    },
    printability: {
      overallVerdict: 'pass-with-warnings',
      checkedAt,
      scaleCheck: { status: 'warning', message: 'Demo STL is oversized and must be rescaled before printing.' },
      manifoldCheck: { status: 'warning', message: 'Demo mesh requires slicer validation before production.' },
      wallThicknessCheck: { status: 'warning', message: 'Wall thickness pending mesh analysis.', warnings: [] },
      overhangCheck: { status: 'warning', message: 'Supports likely required.', needsSupports: true },
      meshDensityCheck: {
        status: 'warning',
        message: 'High triangle count; decimation may be needed for browser preview and slicer performance.',
        triangleCount: DEMO_MODEL_TRIANGLE_COUNT,
      },
    },
    safetyIpWarnings: [
      {
        id: 'ip-originality',
        level: 'warning',
        category: 'ip_character',
        title: 'Original figure only',
        description: 'Collector figure references can guide scale, pose quality, part breakdown, and display expectations, but the generated figure must not copy a protected character, costume, logo, weapon, or exact product design.',
        recommendation: 'Describe the figure as a new character archetype with changed silhouette, clothing, accessories, colors, and base treatment.',
        dismissible: false,
      },
      ...references.map((reference) => ({
        id: `ref-${reference.id}-inspiration`,
        level: 'info' as const,
        category: 'general_warning' as const,
        title: 'Reference marked as inspiration',
        description: `${reference.sourceTitle || reference.sourceUrl || 'Uploaded reference'} is stored for proportion, finish, pose, or quality cues only.`,
        recommendation: 'Do not copy the exact character, logo, costume, weapon, or trade dress from this reference.',
        dismissible: false,
      })),
    ],
    costEstimate: {
      totalUsd: method === 'sla' ? 19.5 : 16.5,
      confidence: 'low',
      breakdown: {
        materials: method === 'sla' ? 13.5 : 10.5,
        fabrication: 0,
        postProcessing: 6,
        providerGeneration: 0,
      },
      method: 'fallback',
      estimatedAt: checkedAt,
      notes: ['Provider generation costs are disabled in demo mode.'],
    },
    exportMetadata: {
      exportedAt: checkedAt,
      exportedBy: project.createdBy,
      format: 'json',
      version: 'draft',
      fileCount: 1,
      totalSizeBytes: DEMO_MODEL_SIZE_BYTES,
      exportedFiles: [
        {
          filename: 'meshy-generated-character-figure-sample.stl',
          format: 'bundle',
          url: DEMO_MODEL_URL,
          sizeBytes: DEMO_MODEL_SIZE_BYTES,
        },
      ],
    },
  };
}

function createReference(input: ReferenceDraftInput): ProjectReference {
  const title = cleanOptional(input.sourceTitle) || cleanOptional(input.fileName) || 'Untitled reference';
  const description =
    cleanOptional(input.sourceDescription) ||
    'Inspiration only. Use for scale, pose, finish quality, and print constraints without copying protected design details.';

  return {
    id: createId(),
    type: input.type,
    source: input.source,
    imageUrl: cleanOptional(input.imageUrl),
    imageThumbnailUrl: cleanOptional(input.imageUrl),
    modelUrl: cleanOptional(input.modelUrl),
    modelFormat: input.modelFormat,
    sourceUrl: cleanOptional(input.sourceUrl),
    sourceTitle: title,
    sourceDescription: description,
    analysis: {
      description,
      tags: ['inspiration-only', input.type, input.source],
      detectedSubjects: ['collectible figure reference'],
      appearsProtected: true,
      protectedEntityName: 'unknown-reference-subject',
    },
    ipFlagged: true,
    ipFlagReason:
      'Stored as inspiration only. Originality rewrite must avoid exact character likeness, brand marks, and trade dress.',
  };
}

function createFigureSpec(
  input: ProjectDraftInput,
  fallback?: ProjectIntake['figureSpec']
): ProjectIntake['figureSpec'] {
  return {
    scale: input.figureScale || fallback?.scale || 'six-inch',
    subjectBrief: input.rawPrompt.trim(),
    pose: cleanOptional(input.figurePose) || fallback?.pose || 'heroic standing pose with a clear silhouette',
    accessories: parseAccessories(input.figureAccessories) || fallback?.accessories || [],
    baseStyle:
      cleanOptional(input.figureBaseStyle) || fallback?.baseStyle || 'simple round display base',
    finishStyle:
      cleanOptional(input.figureFinishStyle) ||
      fallback?.finishStyle ||
      input.designStyle ||
      'premium painted collectible with crisp sculpted details',
    articulation: input.figureArticulation || fallback?.articulation || 'static',
    originalityDirection:
      cleanOptional(input.originalityDirection) ||
      fallback?.originalityDirection ||
      'Use the reference only for figure quality and display expectations; create a new character design.',
  };
}

function createFigureGenerationPrompt(intake: ProjectIntake): string {
  const figure = intake.figureSpec;
  if (!figure) return intake.rawPrompt;

  const accessories = figure.accessories.length > 0 ? figure.accessories.join(', ') : 'none';
  const route = intake.styleRoute || routeIpSafeStyle(intake.rawPrompt);
  const subject = route.riskLevel === 'none' ? figure.subjectBrief : route.safeSubject;
  const directReference = route.detectedTerms.length > 0 ? route.detectedTerms.join(', ') : 'none';
  return [
    `Create an original ${figure.scale} collectible figure.`,
    `Safe style route: ${route.label}.`,
    `Reference family: ${route.sourceFamily}.`,
    `Detected customer reference terms: ${directReference}. Do not use these names, logos, exact costumes, or exact likenesses in the generated model.`,
    `Subject: ${subject}.`,
    `Style direction: ${route.styleDirections.join('; ')}.`,
    `Pose: ${figure.pose}.`,
    `Accessories: ${accessories}.`,
    `Base: ${figure.baseStyle}.`,
    `Finish: ${figure.finishStyle}.`,
    `Articulation: ${figure.articulation}.`,
    `Originality rule: ${figure.originalityDirection}`,
    `Avoid: ${route.avoidTerms.join(', ')}.`,
    intake.ipOverride?.accepted
      ? 'Private risk-review override was acknowledged by the customer; generation still requires manual review and is not cleared for automatic checkout.'
      : 'No IP override accepted; keep output commercially safer and original.',
    'Make the model printable with thickened small details, stable feet or base contact, and no protected logos or exact character likeness.',
  ].join(' ');
}

function createIpOverride(accepted: boolean | undefined, now: string): ProjectIntake['ipOverride'] {
  return {
    accepted: Boolean(accepted),
    acceptedAt: accepted ? now : undefined,
    mode: accepted ? 'private-risk-review' : 'none',
    note: accepted
      ? 'Customer acknowledged the request may involve protected IP references. This records acknowledgement only; it does not clear legal rights or automatic checkout.'
      : 'No customer IP-risk override accepted.',
  };
}

function getScaleGuidance(scale?: FigureSpec['scale']): string {
  switch (scale) {
    case 'mini':
      return 'Aim for a 35-50mm miniature with exaggerated readable details.';
    case 'tabletop':
      return 'Aim for a 75-100mm tabletop display figure with a stable base.';
    case 'one-sixth':
      return 'Aim for a 280-320mm premium figure; expect part splitting for printability.';
    case 'custom':
      return 'Use the user-provided notes for exact sizing and split the figure when it exceeds the printer volume.';
    case 'six-inch':
    default:
      return 'Aim for a 150-165mm collector figure with accessory and base parts sized for desktop resin printing.';
  }
}

function parseAccessories(value?: string): string[] | undefined {
  const accessories = value
    ?.split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return accessories && accessories.length > 0 ? accessories : undefined;
}

function cleanOptional(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `project-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
