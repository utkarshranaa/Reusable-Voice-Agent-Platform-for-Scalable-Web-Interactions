/**
 * Audio Processing Utilities
 * Audio format conversion, preprocessing, and validation
 */

import { logger } from '../utils/logger.js';

export interface AudioConfig {
  sampleRate: number;
  channels: number;
  bitDepth: number;
}

export interface AudioMetadata {
  format: string;
  duration: number;
  sampleRate: number;
  channels: number;
  size: number;
}

const DEFAULT_AUDIO_CONFIG: AudioConfig = {
  sampleRate: 16000,
  channels: 1,
  bitDepth: 16,
};

/**
 * Validate audio buffer format
 */
export function validateAudioBuffer(buffer: Buffer, expectedConfig?: AudioConfig): boolean {
  const config = expectedConfig || DEFAULT_AUDIO_CONFIG;

  // Check if buffer size matches expected format
  const bytesPerSample = config.bitDepth / 8;
  const expectedSize = buffer.length;
  const samplesPerChannel = expectedSize / (config.channels * bytesPerSample);

  return samplesPerChannel > 0 && Number.isInteger(samplesPerChannel);
}

/**
 * Convert audio buffer to required format
 * This is a placeholder - in production, use a library like 'audio-buffer-utils'
 */
export function convertAudioFormat(
  buffer: Buffer,
  fromFormat: AudioConfig,
  toFormat: AudioConfig
): Buffer {
  // For now, just return the buffer as-is
  // In production, implement actual audio conversion
  logger.warn('Audio format conversion not implemented, returning buffer as-is', {
    fromFormat,
    toFormat,
  });

  return buffer;
}

/**
 * Normalize audio volume
 */
export function normalizeAudio(buffer: Buffer): Buffer {
  // Simple normalization - find peak and scale
  const samples = new Int16Array(buffer.buffer, buffer.byteOffset, buffer.length / 2);

  let maxSample = 0;
  for (let i = 0; i < samples.length; i++) {
    const absSample = Math.abs(samples[i]);
    if (absSample > maxSample) {
      maxSample = absSample;
    }
  }

  if (maxSample === 0) {
    return buffer; // Silent audio
  }

  // Calculate gain to reach 90% of max
  const targetLevel = 0.9 * 32768;
  const gain = targetLevel / maxSample;

  const normalized = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    normalized[i] = Math.min(32767, Math.max(-32768, Math.floor(samples[i] * gain)));
  }

  return Buffer.from(normalized.buffer);
}

/**
 * Apply noise reduction (simple gate)
 */
export function applyNoiseGate(buffer: Buffer, threshold: number = 0.01): Buffer {
  const samples = new Int16Array(buffer.buffer, buffer.byteOffset, buffer.length / 2);
  const thresholdValue = threshold * 32768;

  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) < thresholdValue) {
      samples[i] = 0;
    }
  }

  return Buffer.from(samples.buffer);
}

/**
 * Detect silence in audio
 */
export function detectSilence(buffer: Buffer, threshold: number = 0.01): boolean {
  const samples = new Int16Array(buffer.buffer, buffer.byteOffset, buffer.length / 2);
  const thresholdValue = threshold * 32768;

  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += Math.abs(samples[i]);
  }

  const average = sum / samples.length;
  return average < thresholdValue;
}

/**
 * Calculate audio level (RMS)
 */
export function calculateAudioLevel(buffer: Buffer): number {
  const samples = new Int16Array(buffer.buffer, buffer.byteOffset, buffer.length / 2);

  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSquares += samples[i] * samples[i];
  }

  const rms = Math.sqrt(sumSquares / samples.length);
  return rms / 32768; // Normalize to 0-1
}

/**
 * Trim silence from audio buffer
 */
export function trimSilence(
  buffer: Buffer,
  threshold: number = 0.01,
  paddingSamples: number = 1600 // 100ms at 16kHz
): Buffer {
  const samples = new Int16Array(buffer.buffer, buffer.byteOffset, buffer.length / 2);
  const thresholdValue = threshold * 32768;

  // Find start
  let start = 0;
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) > thresholdValue) {
      start = Math.max(0, i - paddingSamples);
      break;
    }
  }

  // Find end
  let end = samples.length;
  for (let i = samples.length - 1; i >= 0; i--) {
    if (Math.abs(samples[i]) > thresholdValue) {
      end = Math.min(samples.length, i + 1 + paddingSamples);
      break;
    }
  }

  if (start >= end) {
    return Buffer.alloc(0); // All silence
  }

  const trimmed = samples.slice(start, end);
  return Buffer.from(trimmed.buffer);
}

/**
 * Split audio into chunks
 */
export function chunkAudio(
  buffer: Buffer,
  chunkDurationMs: number,
  sampleRate: number = 16000
): Buffer[] {
  const samplesPerChunk = (sampleRate * chunkDurationMs) / 1000;
  const bytesPerChunk = samplesPerChunk * 2; // 16-bit samples

  const chunks: Buffer[] = [];
  for (let offset = 0; offset < buffer.length; offset += bytesPerChunk) {
    const end = Math.min(offset + bytesPerChunk, buffer.length);
    chunks.push(buffer.subarray(offset, end));
  }

  return chunks;
}

/**
 * Convert Float32Array to Int16Array
 */
export function floatToInt16(floatArray: Float32Array): Int16Array {
  const int16Array = new Int16Array(floatArray.length);
  for (let i = 0; i < floatArray.length; i++) {
    const sample = Math.max(-1, Math.min(1, floatArray[i]));
    int16Array[i] = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
  }
  return int16Array;
}

/**
 * Convert Int16Array to Float32Array
 */
export function int16ToFloat(int16Array: Int16Array): Float32Array {
  const floatArray = new Float32Array(int16Array.length);
  for (let i = 0; i < int16Array.length; i++) {
    floatArray[i] = int16Array[i] / (int16Array[i] < 0 ? 0x8000 : 0x7FFF);
  }
  return floatArray;
}

/**
 * Encode audio to base64 for WebSocket transmission
 */
export function encodeAudioBase64(buffer: Buffer): string {
  return buffer.toString('base64');
}

/**
 * Decode audio from base64
 */
export function decodeAudioBase64(base64: string): Buffer {
  return Buffer.from(base64, 'base64');
}

/**
 * Calculate audio duration
 */
export function calculateDuration(buffer: Buffer, sampleRate: number = 16000): number {
  const bytesPerSample = 2; // 16-bit
  const channels = 1;
  const totalSamples = buffer.length / (bytesPerSample * channels);
  return totalSamples / sampleRate;
}

/**
 * Get audio metadata
 */
export function getAudioMetadata(buffer: Buffer, format: string = 'raw'): AudioMetadata {
  const sampleRate = DEFAULT_AUDIO_CONFIG.sampleRate;
  const channels = DEFAULT_AUDIO_CONFIG.channels;

  return {
    format,
    duration: calculateDuration(buffer, sampleRate),
    sampleRate,
    channels,
    size: buffer.length,
  };
}
