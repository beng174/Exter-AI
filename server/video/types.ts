import type { CreatorEvidence, VideoAnalysisAccounting, VideoAnalysisResult, VideoCoverage, VideoProcessingMode } from "../../shared/video-analysis.js";
import type { GeminiDiagnostic } from "../../shared/gemini-diagnostic.js";
import type { InferenceGenerationMetadata, InferenceSettings, MediaResolution, VideoSamplingMetadata } from "../../shared/inference-config.js";

export interface StoredVideo {
  mediaId: string;
  absolutePath: string;
  relativePath: string;
  sha256: string;
  bytes: number;
  mimeType: string;
  durationSeconds: number;
  storedAt: string;
  sourceAdId: string;
  brandId: string;
  sourceUrl: string;
}
export interface VideoMediaStore {
  store(input: { adId: string; brandId: string; sourceUrl?: string; signal?: AbortSignal }): Promise<StoredVideo>;
  load(mediaId: string): Promise<StoredVideo | null>;
}
export interface VideoAnalyserInput {
  profiling?: import("../../shared/profiling/schema.js").ProfileInput;
  adId: string;
  brandId: string;
  media: StoredVideo;
  context: { brandName: string; adCopy: string; sourceUrl?: string; creatorEvidence: CreatorEvidence[] };
  processingMode: VideoProcessingMode;
  inferenceSettings?: InferenceSettings;
  mediaResolution?: MediaResolution;
  normalization?: VideoAnalysisResult["normalization"];
  signal?: AbortSignal;
}
export interface VideoProviderResult {
  profileFactors?: Record<string,unknown> | null;
  fields: unknown;
  model: string;
  requestedModel?: string;
  servedModel?: string;
  modelVersion: string | null;
  processingMode: VideoProcessingMode;
  promptVersion: string;
  coverage: VideoCoverage;
  providerRequestId?: string;
  accounting?: VideoAnalysisAccounting;
  inferenceSettings?: InferenceSettings;
  generation?: InferenceGenerationMetadata;
  sampling?: VideoSamplingMetadata;
}
export interface VideoAnalyser {
  readonly provider: string;
  readonly model: string;
  readonly implemented?: boolean;
  analyse(input: VideoAnalyserInput): Promise<VideoProviderResult>;
}
export type VideoErrorCode = "unsupported_mode" | "authentication" | "rate_limit" | "invalid_output" | "unavailable" | "not_implemented" | "configuration" | "budget_paused";
export class VideoProviderError extends Error {
  constructor(public code: VideoErrorCode, message: string, public accounting?: VideoAnalysisAccounting, public diagnostic?: GeminiDiagnostic) { super(message); this.name = "VideoProviderError"; }
}
