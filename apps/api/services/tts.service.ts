/**
 * Text-to-Speech Service
 * ElevenLabs TTS integration
 */

import { ElevenLabsClient } from '@elevenlabs/nodejs';
import { appConfig } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { ServiceError } from '../utils/errors.js';

export interface TTSConfig {
  voiceId: string;
  model: string;
  stability: number;
    similarityBoost: number;
    style: number;
    useSpeakerBoost: boolean;
}

export interface TTSResult {
  audioData: Buffer;
  format: string;
  duration: number;
}

export interface StreamOptions {
  onChunk: (chunk: Buffer) => void;
  onEnd: () => void;
  onError: (error: Error) => void;
}

const DEFAULT_CONFIG: Partial<TTSConfig> = {
  model: 'eleven_multilingual_v2',
  stability: 0.5,
  similarityBoost: 0.75,
  style: 0.0,
  useSpeakerBoost: true,
};

// Default voices (ElevenLabs voice IDs)
const DEFAULT_VOICES: Record<string, string> = {
  // You can configure your preferred voice IDs here
  'aria': '21m00Tcm4TlvDq8ikWAM', // Rachel
  'adam': 'AZnzlk1XvdvUeBnXmlld', // Adam
  'eleven': 'MF3mGyEYCl7XYWbV9V6O', // Eleven
  'fin': 'EXAVITQu4vr4xnSDxMaL', // Fin
};

export class TTSService {
  private client: ElevenLabsClient;

  constructor() {
    this.client = new ElevenLabsClient({
      apiKey: appConfig.elevenlabsApiKey,
    });
  }

  /**
   * Synthesize speech from text
   */
  async synthesize(
    text: string,
    config: Partial<TTSConfig> = {}
  ): Promise<TTSResult> {
    const voiceId = config.voiceId || DEFAULT_VOICES.aria;
    const finalConfig = { ...DEFAULT_CONFIG, ...config, voiceId };

    logger.info('Synthesizing speech', {
      textLength: text.length,
      voiceId,
    });

    try {
      const response = await this.client.textToSpeech.convert(voiceId, {
        text,
        model_id: finalConfig.model,
        voice_settings: {
          stability: finalConfig.stability!,
      similarity_boost: finalConfig.similarityBoost!,
      style: finalConfig.style,
      use_speaker_boost: finalConfig.useSpeakerBoost!,
        },
      });

      // Get audio data as buffer
      const audioBuffer = Buffer.from(await response.arrayBuffer());

      logger.info('Speech synthesis complete', {
        audioSize: audioBuffer.length,
      });

      return {
        audioData: audioBuffer,
        format: 'mp3',
        duration: 0, // ElevenLabs doesn't return duration, would need to calculate
      };
    } catch (error) {
      logger.error('TTS synthesis failed', { error });
      throw new ServiceError('ElevenLabs', 'Speech synthesis failed', error);
    }
  }

  /**
   * Stream speech synthesis
   */
  async synthesizeStream(
    text: string,
    options: StreamOptions,
    config: Partial<TTSConfig> = {}
  ): Promise<void> {
    const voiceId = config.voiceId || DEFAULT_VOICES.aria;
    const finalConfig = { ...DEFAULT_CONFIG, ...config, voiceId };

    logger.info('Starting speech synthesis stream', {
      textLength: text.length,
      voiceId,
    });

    try {
      const stream = await this.client.textToSpeech.convertAsStream(voiceId, {
        text,
        model_id: finalConfig.model,
        output_format: 'mp3_22050_32',
        voice_settings: {
          stability: finalConfig.stability!,
          similarity_boost: finalConfig.similarityBoost!,
          style: finalConfig.style,
          use_speaker_boost: finalConfig.useSpeakerBoost!,
        },
      });

      // Convert stream to chunks
      for await (const chunk of stream) {
        if (chunk instanceof Buffer) {
          options.onChunk(chunk);
        } else if (ArrayBuffer.isView(chunk)) {
          options.onChunk(Buffer.from(chunk.buffer));
        }
      }

      options.onEnd();
    } catch (error) {
      logger.error('TTS stream failed', { error });
      options.onError(new ServiceError('ElevenLabs', 'Stream synthesis failed', error));
    }
  }

  /**
   * Get available voices
   */
  async getVoices(): Promise<any[]> {
    try {
      const response = await this.client.voices.getAll();
      return response.voices || [];
    } catch (error) {
      logger.error('Failed to get voices', { error });
      throw new ServiceError('ElevenLabs', 'Failed to retrieve voices', error);
    }
  }

  /**
   * Get voice settings for a specific voice
   */
  async getVoiceSettings(voiceId: string): Promise<any> {
    try {
      const response = await this.client.voices.getSettings(voiceId);
      return response;
    } catch (error) {
      logger.error('Failed to get voice settings', { voiceId, error });
      throw new ServiceError('ElevenLabs', 'Failed to retrieve voice settings', error);
    }
  }

  /**
   * Synthesize with SSML
   */
  async synthesizeSSML(
    ssml: string,
    config: Partial<TTSConfig> = {}
  ): Promise<TTSResult> {
    const voiceId = config.voiceId || DEFAULT_VOICES.aria;
    const finalConfig = { ...DEFAULT_CONFIG, ...config, voiceId };

    logger.info('Synthesizing SSML', {
      ssmlLength: ssml.length,
      voiceId,
    });

    try {
      const response = await this.client.textToSpeech.convert(voiceId, {
        text: ssml,
        model_id: finalConfig.model,
        voice_settings: {
          stability: finalConfig.stability!,
          similarity_boost: finalConfig.similarityBoost!,
          style: finalConfig.style,
          use_speaker_boost: finalConfig.useSpeakerBoost!,
        },
      });

      const audioBuffer = Buffer.from(await response.arrayBuffer());

      return {
        audioData: audioBuffer,
        format: 'mp3',
        duration: 0,
      };
    } catch (error) {
      logger.error('SSML synthesis failed', { error });
      throw new ServiceError('ElevenLabs', 'SSML synthesis failed', error);
    }
  }

  /**
   * Get default voice ID
   */
  getDefaultVoice(voiceName: string = 'aria'): string {
    return DEFAULT_VOICES[voiceName] || DEFAULT_VOICES.aria;
  }

  /**
   * List available default voices
   */
  listDefaultVoices(): string[] {
    return Object.keys(DEFAULT_VOICES);
  }
}

// Export singleton instance
export const ttsService = new TTSService();
