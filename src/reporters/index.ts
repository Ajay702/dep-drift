import { reportTerminal } from './terminal.js';
import { reportJson } from './json.js';
import { reportMarkdown } from './markdown.js';
import { reportContext } from './context.js';
import type { DriftReport, OutputFormat } from '../types.js';

const reporters: Record<OutputFormat, (r: DriftReport) => void> = {
  terminal: reportTerminal,
  json: reportJson,
  markdown: reportMarkdown,
  context: reportContext,
};

export function report(driftReport: DriftReport, format: OutputFormat): void {
  reporters[format](driftReport);
}
