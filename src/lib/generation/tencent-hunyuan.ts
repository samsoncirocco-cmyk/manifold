import {
  createHash,
  createHmac,
} from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

import { analyzeStlFile } from '@/lib/mesh';
import { GeneratedArtifact } from '@/types/build-packet';

const DEFAULT_ENDPOINT = 'hunyuan.intl.tencentcloudapi.com';
const DEFAULT_REGION = 'ap-singapore';
const SERVICE = 'hunyuan';
const VERSION = '2023-09-01';

export type TencentHunyuanJobStatus = 'WAIT' | 'RUN' | 'FAIL' | 'DONE';

export interface TencentHunyuanFile3D {
  PreviewImageUrl?: string;
  Type?: string;
  Url?: string;
}

export interface TencentHunyuanJobResult {
  status: TencentHunyuanJobStatus;
  errorCode?: string;
  errorMessage?: string;
  requestId?: string;
  resultFiles: TencentHunyuanFile3D[];
}

interface TencentRequestInput {
  action: string;
  endpoint?: string;
  payload: Record<string, unknown>;
  region?: string;
  secretId: string;
  secretKey: string;
  service?: string;
  version?: string;
}

interface DownloadGeneratedModelInput {
  artifact: GeneratedArtifact;
  projectId: string;
  resultFiles: TencentHunyuanFile3D[];
}

export function getTencentHunyuanConfig() {
  const secretId = process.env.TENCENTCLOUD_SECRET_ID;
  const secretKey = process.env.TENCENTCLOUD_SECRET_KEY;
  if (!secretId || !secretKey) {
    throw new Error('Tencent Cloud credentials are not configured.');
  }

  return {
    endpoint: process.env.TENCENT_HUNYUAN_ENDPOINT || DEFAULT_ENDPOINT,
    region: process.env.TENCENTCLOUD_REGION || DEFAULT_REGION,
    secretId,
    secretKey,
    service: SERVICE,
    version: VERSION,
  };
}

export async function submitTencentHunyuanRapidJob(prompt: string): Promise<{
  endpoint: string;
  jobId?: string;
  requestId?: string;
}> {
  const config = getTencentHunyuanConfig();
  const response = await signedTencentRequest({
    ...config,
    action: 'SubmitHunyuanTo3DRapidJob',
    payload: {
      Prompt: prompt.slice(0, 200),
      ResultFormat: 'STL',
      EnableGeometry: true,
      EnablePBR: false,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Tencent Hunyuan request failed with status ${response.status}: ${errorText}`);
  }

  const payloadJson = (await response.json()) as {
    Response?: {
      JobId?: string;
      Error?: { Code?: string; Message?: string };
      RequestId?: string;
    };
  };
  const error = payloadJson.Response?.Error;
  if (error) {
    throw new Error(`Tencent Hunyuan error ${error.Code || 'Unknown'}: ${error.Message || 'No message'}`);
  }

  return {
    endpoint: config.endpoint,
    jobId: payloadJson.Response?.JobId,
    requestId: payloadJson.Response?.RequestId,
  };
}

export async function queryTencentHunyuanRapidJob(jobId: string): Promise<TencentHunyuanJobResult> {
  const config = getTencentHunyuanConfig();
  const response = await signedTencentRequest({
    ...config,
    action: 'QueryHunyuanTo3DRapidJob',
    payload: { JobId: jobId },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Tencent Hunyuan query failed with status ${response.status}: ${errorText}`);
  }

  const payloadJson = (await response.json()) as {
    Response?: {
      Error?: { Code?: string; Message?: string };
      ErrorCode?: string;
      ErrorMessage?: string;
      RequestId?: string;
      ResultFile3Ds?: TencentHunyuanFile3D[];
      Status?: TencentHunyuanJobStatus;
    };
  };
  const error = payloadJson.Response?.Error;
  if (error) {
    throw new Error(`Tencent Hunyuan error ${error.Code || 'Unknown'}: ${error.Message || 'No message'}`);
  }

  return {
    status: payloadJson.Response?.Status || 'RUN',
    errorCode: payloadJson.Response?.ErrorCode || undefined,
    errorMessage: payloadJson.Response?.ErrorMessage || undefined,
    requestId: payloadJson.Response?.RequestId,
    resultFiles: payloadJson.Response?.ResultFile3Ds || [],
  };
}

export async function downloadTencentGeneratedModel({
  artifact,
  projectId,
  resultFiles,
}: DownloadGeneratedModelInput): Promise<GeneratedArtifact | null> {
  const resultFile = findDownloadableModel(resultFiles);
  if (!resultFile?.Url) return null;

  const response = await fetch(resultFile.Url);
  if (!response.ok) {
    throw new Error(`Tencent model download failed with status ${response.status}.`);
  }

  const body = Buffer.from(await response.arrayBuffer());
  const format = getModelFormat(resultFile);
  const fileName = `${Date.now()}-tencent-hunyuan-${artifact.providerJobId || 'model'}.${format}`;
  const uploadDir = path.join(process.cwd(), 'public', 'uploads', projectId, 'generated');
  const uploadPath = path.join(uploadDir, fileName);
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(uploadPath, body);

  const modelUrl = `/uploads/${projectId}/generated/${fileName}`;
  const meshInfo =
    format === 'stl'
      ? toMeshInfo(await analyzeStlFile(uploadPath), body.byteLength)
      : {
          ...artifact.meshInfo,
          fileSizeBytes: body.byteLength,
        };

  return {
    ...artifact,
    status: 'done',
    modelUrl,
    modelFormat: format,
    previewUrl: modelUrl,
    thumbnailUrl: resultFile.PreviewImageUrl || artifact.thumbnailUrl,
    meshInfo,
    generatedAt: new Date().toISOString(),
    generationParams: {
      ...artifact.generationParams,
      hunyuanStatus: 'DONE',
      hunyuanResultType: resultFile.Type,
      hunyuanResultUrlSaved: true,
      lifecycle: ['queued', 'generated', 'downloaded'],
      source: 'Tencent Hunyuan 3D Rapid job completed and the generated model was downloaded.',
    },
    printabilityPassed: undefined,
  };
}

function toMeshInfo(
  analysis: Awaited<ReturnType<typeof analyzeStlFile>>,
  fileSizeBytes: number
): GeneratedArtifact['meshInfo'] {
  return {
    triangleCount: analysis.triangleCount,
    fileSizeBytes,
    boundingBox: analysis.boundingBox,
    detectedUnit: analysis.detectedUnit,
    isWatertight: undefined,
    hasNonManifoldEdges: undefined,
    wallThicknessWarnings: analysis.warnings.map((warning) => ({
      location: warning.code,
      thicknessMm: 0,
      threshold: 0,
      severity: warning.severity === 'critical' ? 'critical' : warning.severity,
    })),
  };
}

function findDownloadableModel(resultFiles: TencentHunyuanFile3D[]): TencentHunyuanFile3D | null {
  return (
    resultFiles.find((file) => isSupportedFormat(getModelFormat(file))) ||
    resultFiles.find((file) => Boolean(file.Url)) ||
    null
  );
}

function getModelFormat(file: TencentHunyuanFile3D): GeneratedArtifact['modelFormat'] {
  const type = file.Type?.toLowerCase();
  if (isSupportedFormat(type)) return type;

  const extension = file.Url?.split('?')[0]?.split('.').pop()?.toLowerCase();
  if (isSupportedFormat(extension)) return extension;

  return 'stl';
}

function isSupportedFormat(value: string | undefined): value is GeneratedArtifact['modelFormat'] {
  return value === 'stl' || value === 'glb' || value === 'obj' || value === 'usdz';
}

async function signedTencentRequest(input: TencentRequestInput): Promise<Response> {
  const endpoint = input.endpoint || DEFAULT_ENDPOINT;
  const service = input.service || SERVICE;
  const version = input.version || VERSION;
  const region = input.region || DEFAULT_REGION;
  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const body = JSON.stringify(input.payload);
  const hashedRequestPayload = sha256Hex(body);
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${endpoint}\nx-tc-action:${input.action.toLowerCase()}\n`;
  const signedHeaders = 'content-type;host;x-tc-action';
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    hashedRequestPayload,
  ].join('\n');
  const credentialScope = `${date}/${service}/tc3_request`;
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(timestamp),
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const secretDate = hmacSha256(`TC3${input.secretKey}`, date);
  const secretService = hmacSha256(secretDate, service);
  const secretSigning = hmacSha256(secretService, 'tc3_request');
  const signature = hmacSha256Hex(secretSigning, stringToSign);
  const authorization = `TC3-HMAC-SHA256 Credential=${input.secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(`https://${endpoint}`, {
    method: 'POST',
    headers: {
      authorization,
      'content-type': 'application/json; charset=utf-8',
      host: endpoint,
      'x-tc-action': input.action,
      'x-tc-region': region,
      'x-tc-timestamp': String(timestamp),
      'x-tc-version': version,
    },
    body,
  });
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function hmacSha256(key: string | Buffer, value: string): Buffer {
  return createHmac('sha256', key).update(value, 'utf8').digest();
}

function hmacSha256Hex(key: string | Buffer, value: string): string {
  return createHmac('sha256', key).update(value, 'utf8').digest('hex');
}
