import { reportTerminal } from './terminal.js';
import { reportJson } from './json.js';
import { reportMarkdown } from './markdown.js';
import type { DriftReport, OutputFormat } from '../types.js';

export function report(driftReport: DriftReport, format: OutputFormat): void {
  switch (format) {
    case 'json':
      reportJson(driftReport);
      break;
    case 'markdown':
      reportMarkdown(driftReport);
      break;
    case 'terminal':
    default:
      reportTerminal(driftReport);
      break;
  }
}
