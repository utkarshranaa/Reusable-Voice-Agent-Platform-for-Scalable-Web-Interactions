/**
 * Logger Utility
 * Simple structured logging for the application
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  [key: string]: any;
}

class Logger {
  private level: LogLevel;
  private prefix?: string;

  constructor(prefix?: string, level: LogLevel = 'info') {
    this.prefix = prefix;
    this.level = level;
  }

  private shouldLog(level: LogLevel): boolean {
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
    return levels.indexOf(level) >= levels.indexOf(this.level);
  }

  private formatMessage(level: LogLevel, message: string, context?: LogContext): string {
    const timestamp = new Date().toISOString();
    const prefix = this.prefix ? `[${this.prefix}]` : '';
    const contextStr = context ? ` ${JSON.stringify(context)}` : '';
    return `${timestamp} ${prefix} ${level.toUpperCase()}: ${message}${contextStr}`;
  }

  debug(message: string, context?: LogContext): void {
    if (this.shouldLog('debug')) {
      console.log(this.formatMessage('debug', message, context));
    }
  }

  info(message: string, context?: LogContext): void {
    if (this.shouldLog('info')) {
      console.log(this.formatMessage('info', message, context));
    }
  }

  warn(message: string, context?: LogContext): void {
    if (this.shouldLog('warn')) {
      console.warn(this.formatMessage('warn', message, context));
    }
  }

  error(message: string, error?: Error | LogContext): void {
    if (this.shouldLog('error')) {
      if (error instanceof Error) {
        console.error(this.formatMessage('error', message, {
          message: error.message,
          stack: error.stack,
        }));
      } else {
        console.error(this.formatMessage('error', message, error));
      }
    }
  }

  child(prefix: string): Logger {
    return new Logger(
      this.prefix ? `${this.prefix}:${prefix}` : prefix,
      this.level
    );
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }
}

// Create default logger
const defaultLogger = new Logger('VoiceAgent', process.env.LOG_LEVEL as LogLevel || 'info');

export { Logger, defaultLogger as logger };
