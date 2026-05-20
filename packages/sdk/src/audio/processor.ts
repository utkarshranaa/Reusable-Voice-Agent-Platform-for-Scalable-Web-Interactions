/**
 * Audio Processor
 * Handles microphone capture and audio processing
 */

export class AudioProcessor {
  private stream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private onData: ((data: ArrayBuffer) => void) | null = null;
  private onLevelCallback: ((level: number) => void) | null = null;
  private isRecording: boolean = false;
  private animationFrame: number | null = null;

  constructor() {}

  /**
   * Start capturing audio
   */
  async start(onData: (data: ArrayBuffer) => void): Promise<void> {
    if (this.isRecording) {
      return;
    }

    // Get microphone access
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: 16000,
      },
    });

    // Setup audio context for level detection
    this.audioContext = new AudioContext();
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 256;

    const source = this.audioContext.createMediaStreamSource(this.stream);
    source.connect(this.analyser);

    // Start monitoring audio level
    this.monitorLevel();

    // Setup media recorder
    this.mediaRecorder = new MediaRecorder(this.stream, {
      mimeType: 'audio/webm;codecs=opus',
    });

    this.onData = onData;

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0 && this.onData) {
        event.data.arrayBuffer().then(buffer => {
          this.onData(buffer);
        });
      }
    };

    this.mediaRecorder.start(250); // Send chunks every 250ms
    this.isRecording = true;
  }

  /**
   * Stop capturing audio
   */
  stop(): void {
    if (!this.isRecording) {
      return;
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }

    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
    }

    if (this.audioContext) {
      this.audioContext.close();
    }

    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }

    this.stream = null;
    this.mediaRecorder = null;
    this.audioContext = null;
    this.analyser = null;
    this.isRecording = false;
  }

  /**
   * Monitor audio level
   */
  private monitorLevel(): void {
    if (!this.analyser || !this.isRecording) {
      return;
    }

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    const checkLevel = () => {
      if (!this.analyser || !this.isRecording) {
        return;
      }

      this.analyser.getByteFrequencyData(dataArray);

      // Calculate average volume
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const average = sum / dataArray.length;
      const level = average / 255;

      if (this.onLevelCallback) {
        this.onLevelCallback(level);
      }

      this.animationFrame = requestAnimationFrame(checkLevel);
    };

    checkLevel();
  }

  /**
   * Set audio level callback
   */
  on(event: 'level', callback: (level: number) => void): void {
    if (event === 'level') {
      this.onLevelCallback = callback;
    }
  }

  /**
   * Check if currently recording
   */
  isRecordingNow(): boolean {
    return this.isRecording;
  }

  /**
   * Destroy the processor
   */
  destroy(): void {
    this.stop();
    this.onData = null;
    this.onLevelCallback = null;
  }
}
