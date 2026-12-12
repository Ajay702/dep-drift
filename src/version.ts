import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const pkgPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json');

export const VERSION: string = (JSON.parse(readFileSync(pkgPath, 'utf-8')) as { version: string }).version;
export const USER_AGENT = `dep-drift/${VERSION} (https://github.com/Ajay702/dep-drift)`;
