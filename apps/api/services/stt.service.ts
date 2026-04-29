/**
 * Speech-to-Text Service
 * Deepgram streaming transcription
 */

import { createClient, DeepgramClient, LiveTranscriptionEvents } from '@deepgram/sdk';
import { appConfig } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { ServiceError } from '../utils/errors.js';

export interface TranscriptionConfig {
  language: string;
  model: string;
  smartFormat: boolean;
  punctuate: boolean;
  profanityFilter: boolean;
  interimResults: boolean;
  endpointing: boolean;
}

export interface TranscriptionResult {
  transcript: string;
  isFinal: boolean;
  confidence: number;
  words?: Array<{
    word: string;
    confidence: number;
    start: number;
    end: number;
  }>;
}

export interface TranscriptionCallback {
  onResult: (result: TranscriptionResult) => void;
  onError: (error: Error) => void;
  onOpen: () => void;
  onClose: () => void;
}

const DEFAULT_CONFIG: TranscriptionConfig = {
  language: 'en-US',
  model: 'nova-2',
  smartFormat: true,
  punctuate: true,
  profanityFilter: true,
  interimResults: true,
  endpointing: true,
};

export class STTService {
  private client: DeepgramClient;

  constructor() {
    this.client = createClient(appConfig.deepgramApiKey);
  }

  /**
   * Create a live transcription connection
   */
  async createLiveConnection(
    config: Partial<TranscriptionConfig> = {},
    callbacks: TranscriptionCallback
  ): Promise<WebSocket> {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };

    logger.info('Creating Deepgram live connection', { config: finalConfig });

    try {
      const connection = this.client.listen.livetranscript(finalConfig);

      // Set up event handlers
      connection.on(LiveTranscriptionEvents.Open, () => {
        logger.info('Deepgram connection opened');
        callbacks.onOpen();
      });

      connection.on(LiveTranscriptionEvents.Transcript, (data: any) => {
        this.handleTranscript(data, callbacks);
      });

      connection.on(LiveTranscriptionEvents.Error, (error: any) => {
        logger.error('Deepgram error', { error });
        callbacks.onError(new ServiceError('Deepgram', error.message || 'Transcription error'));
      });

      connection.on(LiveTranscriptionEvents.Close, () => {
        logger.info('Deepgram connection closed');
        callbacks.onClose();
      });

      return connection as unknown as WebSocket;
    } catch (error) {
      logger.error('Failed to create Deepgram connection', { error });
      throw new ServiceError('Deepgram', 'Failed to create transcription connection', error);
    }
  }

  /**
   * Handle transcript event from Deepgram
   */
  private handleTranscript(data: any, callbacks: TranscriptionCallback): void {
    try {
      const result = this.parseTranscript(data);
      if (result) {
        callbacks.onResult(result);
      }
    } catch (error) {
      logger.error('Failed to parse transcript', { error });
    }
  }

  /**
   * Parse Deepgram transcript response
   */
  private parseTranscript(data: any): TranscriptionResult | null {
    if (!data.channel || !data.channel.alternatives || data.channel.alternatives.length === 0) {
      return null;
    }

    const alternative = data.channel.alternatives[0];
    const transcript = alternative.transcript?.trim();

    if (!transcript) {
      return null;
    }

    const result: TranscriptionResult = {
      transcript,
      isFinal: data.is_final || false,
      confidence: alternative.confidence || 0,
    };

    // Include word-level timing if available
    if (alternative.words && alternative.words.length > 0) {
      result.words = alternative.words.map((word: any) => ({
        word: word.word,
        confidence: word.confidence,
        start: word.start,
        end: word.end,
      }));
    }

    return result;
  }

  /**
   * Send audio data to the transcription connection
   */
  sendAudio(connection: WebSocket, audioData: ArrayBuffer): void {
    if (connection.readyState === WebSocket.OPEN) {
      connection.send(audioData);
    }
  }

  /**
   * Finish transcription and get final results
   */
  finishTranscription(connection: WebSocket): void {
    if (connection.readyState === WebSocket.OPEN) {
      connection.send(JSON.stringify({ type: 'CloseStream' }));
    }
  }

  /**
   * Close the transcription connection
   */
  closeConnection(connection: WebSocket): void {
    if (connection.readyState === WebSocket.OPEN) {
      connection.close();
    }
  }

  /**
   * Pre-recorded transcription (for file uploads)
   */
  async transcribeFile(
    audioBuffer: Buffer,
    mimeType: string,
    config: Partial<TranscriptionConfig> = {}
  ): Promise<TranscriptionResult> {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };

    logger.info('Transcribing file', {
      mimeType,
      size: audioBuffer.length,
    });

    try {
      const { result, error } = await this.client.listen.prerecorded.transcribeFile(
        audioBuffer,
        {
          mimetype: mimeType,
          ...finalConfig,
        }
      );

      if (error) {
        throw new ServiceError('Deepgram', error.message || 'File transcription failed');
      }

      if (!result || !result.results || !result.results.channels) {
        throw new ServiceError('Deepgram', 'No transcription results returned');
      }

      const channel = result.results.channels[0];
      const alternative = channel.alternatives[0];

      return {
        transcript: alternative.transcript || '',
        isFinal: true,
        confidence: alternative.confidence || 0,
        words: alternative.words?.map((word: any) => ({
          word: word.word,
          confidence: word.confidence,
          start: word.start,
          end: word.end,
        })),
      };
    } catch (error) {
      logger.error('File transcription failed', { error });
      throw error;
    }
  }
}

// Export singleton instance
export const sttService = new STTService();
