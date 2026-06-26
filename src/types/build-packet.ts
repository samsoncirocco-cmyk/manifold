// Build Packet v0 TypeScript types
// Source: docs/build-packet-schema.md

// ============================================================================
// Top-Level
// ============================================================================

export interface BuildPacketV0 {
  schemaVersion: 'build-packet.v0';
  project: BuildProject;
  intake: ProjectIntake;
  references: ProjectReference[];
  ipSafetyRewrite: IpSafetyRewrite;
  enhancedSpec: EnhancedSpec;
  generatedArtifacts: GeneratedArtifact[];
  materials: MaterialLineItem[];
  assemblySteps: AssemblyStep[];
  fabrication: FabricationConstraints;
  printability: PrintabilityReport;
  safetyIpWarnings: SafetyIpWarning[];
  costEstimate: CostEstimate;
  exportMetadata: ExportMetadata;
}

// ============================================================================
// 1. BuildProject
// ============================================================================

export interface BuildProject {
  id: string;
  name: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  tags: string[];
  thumbnailUrl?: string;
}

export type ProjectStatus =
  | 'draft'
  | 'intake'
  | 'enhancing'
  | 'generating'
  | 'review'
  | 'packet'
  | 'exported'
  | 'archived';

// ============================================================================
// 2. ProjectIntake
// ============================================================================

export interface ProjectIntake {
  rawPrompt: string;
  category?: ObjectCategory;
  designStyle?: string;
  targetUseCase?: string;
  fabricationMethod?: FabricationMethod;
  targetScaleMm?: { x: number; y: number; z: number };
  materialPreference?: string;
  budgetUsd?: number;
  complexity?: 'simple' | 'moderate' | 'complex';
  generationProvider?: GenerationProviderId;
  figureSpec?: FigureSpec;
  styleRoute?: StyleRoute;
  ipOverride?: IpOverrideAcknowledgement;
  notes?: string;
}

export interface StyleRoute {
  id: string;
  label: string;
  detectedTerms: string[];
  sourceFamily: string;
  safeSubject: string;
  styleDirections: string[];
  avoidTerms: string[];
  riskLevel: 'none' | 'reference' | 'high';
}

export interface IpOverrideAcknowledgement {
  accepted: boolean;
  acceptedAt?: string;
  mode: 'none' | 'private-risk-review';
  note: string;
}

export interface FigureSpec {
  scale: 'mini' | 'tabletop' | 'six-inch' | 'one-sixth' | 'custom';
  subjectBrief: string;
  pose: string;
  accessories: string[];
  baseStyle: string;
  finishStyle: string;
  articulation: 'static' | 'swappable-parts' | 'articulated';
  originalityDirection: string;
}

export type ObjectCategory =
  | 'decorative'
  | 'functional'
  | 'wearable'
  | 'container'
  | 'figurine'
  | 'wall-art'
  | 'tool'
  | 'custom';

export type FabricationMethod =
  | 'fdm'
  | 'sla'
  | 'laser-cut'
  | 'cnc'
  | 'hand'
  | 'unknown';

// ============================================================================
// 3. ProjectReference
// ============================================================================

export interface ProjectReference {
  id: string;
  type: ReferenceType;
  source: ReferenceSource;
  imageUrl?: string;
  imageThumbnailUrl?: string;
  modelUrl?: string;
  modelFormat?: 'stl' | 'obj' | 'glb' | 'usdz';
  sourceUrl?: string;
  sourceTitle?: string;
  sourceDescription?: string;
  analysis?: ReferenceAnalysis;
  ipFlagged?: boolean;
  ipFlagReason?: string;
}

export type ReferenceType = 'image' | 'model' | 'url' | 'sketch';
export type ReferenceSource = 'upload' | 'url' | 'generated';

export interface ReferenceAnalysis {
  description: string;
  tags: string[];
  dominantColors?: string[];
  detectedSubjects?: string[];
  estimatedScale?: { x: number; y: number; z: number; unit: string };
  appearsProtected?: boolean;
  protectedEntityName?: string;
}

// ============================================================================
// 4. IpSafetyRewrite
// ============================================================================

export interface IpSafetyRewrite {
  rewriteApplied: boolean;
  originalPrompt: string;
  rewrittenPrompt: string;
  changes: IpRewriteChange[];
  blocked: boolean;
  blockReason?: string;
}

export interface IpRewriteChange {
  type: 'ip_character' | 'ip_brand' | 'safety_weapon' | 'safety_electrical' | 'safety_mechanical' | 'other';
  description: string;
  originalFragment: string;
  replacementFragment: string;
}

// ============================================================================
// 5. EnhancedSpec
// ============================================================================

export interface EnhancedSpec {
  generationPrompt: string;
  negativePrompt?: string;
  designSpec: DesignSpec;
  materialsSpec: MaterialsSpec;
  fabricationSpec: FabricationSpec;
  councilMembers: string[];
  providerId: string;
  providerModel?: string;
  enhancedAt: string;
  enhancementVersion: string;
}

export interface DesignSpec {
  category: ObjectCategory;
  style: string;
  formDescription: string;
  keyFeatures: string[];
  aestheticNotes: string;
  scaleGuidance: string;
}

export interface MaterialsSpec {
  recommendedMaterial: string;
  alternativeMaterials: string[];
  materialConstraints: string[];
}

export interface FabricationSpec {
  recommendedMethod: FabricationMethod;
  alternativeMethods: FabricationMethod[];
  layerHeightMm?: number;
  infillPercentage?: number;
  printTimeEstimateMinutes?: number;
  supportsRequired: boolean;
  supportType?: 'tree' | 'standard' | 'none';
  postProcessingNotes: string[];
}

// ============================================================================
// 6. GeneratedArtifact
// ============================================================================

export interface GeneratedArtifact {
  id: string;
  projectId: string;
  versionId: string;
  provider: GenerationProviderId;
  providerJobId?: string;
  status?: GenerationStatus;
  modelUrl: string;
  modelFormat: 'stl' | 'obj' | 'glb' | 'usdz';
  thumbnailUrl?: string;
  previewUrl?: string;
  meshInfo: MeshInfo;
  isPrimary: boolean;
  generatedAt: string;
  generationPrompt: string;
  generationParams?: Record<string, unknown>;
  generationDurationMs?: number;
  costCents?: number;
  printabilityPassed?: boolean;
}

export type GenerationStatus = 'demo' | 'queued' | 'running' | 'done' | 'failed';

export interface MeshInfo {
  triangleCount: number;
  fileSizeBytes: number;
  boundingBox: {
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
    size: { x: number; y: number; z: number };
  };
  detectedUnit?: 'mm' | 'cm' | 'm' | 'inch' | 'unknown';
  isWatertight?: boolean;
  hasNonManifoldEdges?: boolean;
  wallThicknessWarnings?: WallThicknessWarning[];
}

export interface WallThicknessWarning {
  location: string;
  thicknessMm: number;
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
}

export type GenerationProviderId = 'meshy' | 'tencent' | 'demo';

// ============================================================================
// 7. MaterialLineItem
// ============================================================================

export interface MaterialLineItem {
  id: string;
  name: string;
  category: MaterialCategory;
  quantity: number;
  unit: MaterialUnit;
  estimatedCostUsd: number;
  source?: string;
  notes?: string;
}

export type MaterialCategory =
  | 'filament'
  | 'resin'
  | 'sheet'
  | 'hardware'
  | 'finish'
  | 'other';

export type MaterialUnit = 'grams' | 'milliliters' | 'pieces' | 'meters' | 'sheets';

// ============================================================================
// 8. AssemblyStep
// ============================================================================

export interface AssemblyStep {
  stepNumber: number;
  title: string;
  description: string;
  durationMinutes?: number;
  toolsRequired?: string[];
  materialsRef?: string[];
  safetyNotes?: string[];
  imageUrl?: string;
}

// ============================================================================
// 9. FabricationConstraints
// ============================================================================

export interface FabricationConstraints {
  method: FabricationMethod;
  maxBuildVolumeMm: { x: number; y: number; z: number };
  fitsInSinglePrint: boolean;
  partSplits?: PartSplit[];
  recommendedOrientation?: string;
  supportMaterialRequired: boolean;
  supportMaterialVolumeCm3?: number;
  notes: string[];
}

export interface PartSplit {
  partName: string;
  splitReason: string;
  modelUrl?: string;
  assemblyNote: string;
}

// ============================================================================
// 10. PrintabilityReport
// ============================================================================

export interface PrintabilityReport {
  overallVerdict: 'pass' | 'pass-with-warnings' | 'fail';
  checkedAt: string;
  scaleCheck: PrintabilityCheck;
  manifoldCheck: PrintabilityCheck & { isWatertight?: boolean; nonManifoldEdges?: number };
  wallThicknessCheck: PrintabilityCheck & { minThicknessMm?: number; warnings: WallThicknessWarning[] };
  overhangCheck: PrintabilityCheck & { maxOverhangAngleDeg?: number; needsSupports: boolean };
  meshDensityCheck: PrintabilityCheck & { triangleCount: number };
}

export interface PrintabilityCheck {
  status: 'ok' | 'warning' | 'fail';
  message: string;
}

// ============================================================================
// 11. SafetyIpWarning
// ============================================================================

export interface SafetyIpWarning {
  id: string;
  level: 'info' | 'warning' | 'critical' | 'blocked';
  category: SafetyIpCategory;
  title: string;
  description: string;
  recommendation?: string;
  dismissible: boolean;
}

export type SafetyIpCategory =
  | 'ip_character'
  | 'ip_brand'
  | 'ip_trademark'
  | 'safety_weapon'
  | 'safety_electrical'
  | 'safety_mechanical'
  | 'safety_food_contact'
  | 'safety_structural'
  | 'general_warning';

// ============================================================================
// 12. CostEstimate
// ============================================================================

export interface CostEstimate {
  totalUsd: number;
  confidence: 'low' | 'medium' | 'high';
  breakdown: CostBreakdown;
  method: 'quick' | 'ai-analysis' | 'fallback';
  estimatedAt: string;
  notes?: string[];
}

export interface CostBreakdown {
  materials: number;
  fabrication: number;
  postProcessing: number;
  providerGeneration: number;
  shipping?: number;
  other?: number;
}

// ============================================================================
// 13. ExportMetadata
// ============================================================================

export interface ExportMetadata {
  exportedAt: string;
  exportedBy: string;
  format: ExportFormat;
  version: string;
  fileCount: number;
  totalSizeBytes: number;
  exportedFiles: ExportedFile[];
}

export type ExportFormat = 'json' | 'markdown' | 'pdf' | 'bundle';

export interface ExportedFile {
  filename: string;
  format: ExportFormat;
  url?: string;
  sizeBytes: number;
}
