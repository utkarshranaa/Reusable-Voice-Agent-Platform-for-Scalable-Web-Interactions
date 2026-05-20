/**
 * Widget UI Component
 * Floating chat/mic widget
 */

export interface WidgetTheme {
  primaryColor?: string;
  position?: 'bottom-right' | 'bottom-left';
  customCss?: string;
}

export class WidgetUI {
  private container: HTMLElement | null = null;
  private button: HTMLElement | null = null;
  private panel: HTMLElement | null = null;
  private transcript: HTMLElement | null = null;
  private isExpanded: boolean = false;
  private isListening: boolean = false;
  private theme: WidgetTheme;
  private onToggleCallback: (() => void) | null = null;

  constructor(theme: WidgetTheme) {
    this.theme = theme;
  }

  /**
   * Initialize the widget
   */
  async init(): Promise<void> {
    if (this.container) {
      return;
    }

    // Create container
    this.container = document.createElement('div');
    this.container.id = 'voice-agent-widget';
    this.applyStyles();

    // Create toggle button
    this.button = document.createElement('button');
    this.button.id = 'voice-agent-button';
    this.button.innerHTML = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
        <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
      </svg>
    `;
    this.button.onclick = () => this.handleToggle();

    // Create panel
    this.panel = document.createElement('div');
    this.panel.id = 'voice-agent-panel';
    this.panel.innerHTML = `
      <div class="voice-agent-header">
        <span>Voice Assistant</span>
        <button id="voice-agent-close">&times;</button>
      </div>
      <div class="voice-agent-transcript" id="voice-agent-transcript">
        <div class="voice-agent-welcome">Click the microphone and start speaking...</div>
      </div>
      <div class="voice-agent-controls">
        <button id="voice-agent-mic">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
            <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
          </svg>
        </button>
      </div>
      <div class="voice-agent-status" id="voice-agent-status"></div>
    `;

    // Setup panel interactions
    const closeButton = this.panel.querySelector('#voice-agent-close');
    if (closeButton) {
      closeButton.onclick = () => this.hide();
    }

    const micButton = this.panel.querySelector('#voice-agent-mic');
    if (micButton) {
      micButton.onclick = () => this.handleToggle();
    }

    this.transcript = this.panel.querySelector('#voice-agent-transcript');

    // Append to container
    this.container.appendChild(this.button);
    this.container.appendChild(this.panel);

    // Add to DOM
    document.body.appendChild(this.container);
  }

  /**
   * Show the widget
   */
  show(): void {
    if (this.container) {
      this.container.style.display = 'block';
    }
  }

  /**
   * Hide the widget
   */
  hide(): void {
    if (this.container) {
      this.container.style.display = 'none';
    }
    this.isExpanded = false;
    this.updatePanelVisibility();
  }

  /**
   * Set listening state
   */
  setListening(listening: boolean): void {
    this.isListening = listening;

    if (this.button) {
      this.button.classList.toggle('listening', listening);
    }

    const micButton = this.panel?.querySelector('#voice-agent-mic');
    if (micButton) {
      micButton.classList.toggle('listening', listening);
    }

    this.updateStatus(listening ? 'Listening...' : 'Ready');
  }

  /**
   * Add transcript entry
   */
  addTranscript(role: 'user' | 'assistant', content: string): void {
    if (!this.transcript) {
      return;
    }

    // Remove welcome message
    const welcome = this.transcript.querySelector('.voice-agent-welcome');
    if (welcome) {
      welcome.remove();
    }

    const entry = document.createElement('div');
    entry.className = `voice-agent-message voice-agent-${role}`;
    entry.textContent = content;

    this.transcript.appendChild(entry);
    this.transcript.scrollTop = this.transcript.scrollHeight;
  }

  /**
   * Update status text
   */
  private updateStatus(text: string): void {
    const status = this.panel?.querySelector('#voice-agent-status');
    if (status) {
      status.textContent = text;
    }
  }

  /**
   * Handle toggle
   */
  private handleToggle(): void {
    if (!this.isExpanded) {
      this.showPanel();
    } else {
      if (this.onToggleCallback) {
        this.onToggleCallback();
      }
    }
  }

  /**
   * Show panel
   */
  private showPanel(): void {
    this.isExpanded = true;
    this.updatePanelVisibility();
  }

  /**
   * Update panel visibility
   */
  private updatePanelVisibility(): void {
    if (this.panel) {
      this.panel.style.display = this.isExpanded ? 'block' : 'none';
    }

    if (this.button) {
      this.button.style.display = this.isExpanded ? 'none' : 'flex';
    }
  }

  /**
   * Apply styles
   */
  private applyStyles(): void {
    if (!this.container) {
      return;
    }

    const primaryColor = this.theme.primaryColor || '#667eea';
    const position = this.theme.position || 'bottom-right';

    const style = document.createElement('style');
    style.textContent = `
      #voice-agent-widget {
        position: fixed;
        ${position === 'bottom-right' ? 'right: 20px;' : 'left: 20px;'}
        bottom: 20px;
        z-index: 9999;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }

      #voice-agent-button {
        width: 60px;
        height: 60px;
        border-radius: 50%;
        background: ${primaryColor};
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
        transition: all 0.2s;
      }

      #voice-agent-button:hover {
        transform: scale(1.05);
        box-shadow: 0 6px 25px rgba(0, 0, 0, 0.3);
      }

      #voice-agent-button.listening {
        background: #ef4444;
        animation: pulse 1.5s infinite;
      }

      @keyframes pulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.4); }
        50% { box-shadow: 0 0 0 10px rgba(239, 68, 68, 0); }
      }

      #voice-agent-panel {
        position: absolute;
        bottom: 80px;
        ${position === 'bottom-right' ? 'right: 0;' : 'left: 0;'}
        width: 350px;
        max-height: 500px;
        background: white;
        border-radius: 16px;
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
        display: none;
        flex-direction: column;
      }

      .voice-agent-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 16px;
        border-bottom: 1px solid #eee;
        font-weight: 600;
        color: #333;
      }

      #voice-agent-close {
        background: none;
        border: none;
        font-size: 24px;
        cursor: pointer;
        color: #999;
        padding: 0;
        width: 24px;
        height: 24px;
      }

      .voice-agent-transcript {
        flex: 1;
        overflow-y: auto;
        padding: 16px;
        max-height: 300px;
      }

      .voice-agent-message {
        margin-bottom: 12px;
        padding: 10px 14px;
        border-radius: 12px;
        max-width: 80%;
      }

      .voice-agent-user {
        background: #f0f0f0;
        color: #333;
        margin-left: auto;
      }

      .voice-agent-assistant {
        background: ${primaryColor};
        color: white;
      }

      .voice-agent-welcome {
        color: #999;
        text-align: center;
        padding: 20px;
      }

      .voice-agent-controls {
        display: flex;
        justify-content: center;
        padding: 16px;
        border-top: 1px solid #eee;
      }

      #voice-agent-mic {
        width: 50px;
        height: 50px;
        border-radius: 50%;
        background: ${primaryColor};
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        transition: all 0.2s;
      }

      #voice-agent-mic:hover {
        transform: scale(1.05);
      }

      #voice-agent-mic.listening {
        background: #ef4444;
      }

      .voice-agent-status {
        text-align: center;
        padding: 8px;
        font-size: 12px;
        color: #999;
      }

      ${this.theme.customCss || ''}
    `;

    document.head.appendChild(style);
  }

  /**
   * Destroy the widget
   */
  destroy(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.button = null;
    this.panel = null;
    this.transcript = null;
  }
}
