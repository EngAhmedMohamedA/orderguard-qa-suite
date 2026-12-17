import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export type IntegrityCheck = {
  ruleId: string;
  sql: string;
};

const CHECK_FILE = path.resolve(process.cwd(), 'sql', 'integrity_checks.sql');

/** Splits the SQL file on its `-- @rule <id>` markers; each block ends with one SELECT. */
export function parseIntegrityChecks(text: string): IntegrityCheck[] {
  const parts = text.split(/^-- @rule[ \t]+(\S+)[ \t]*$/m);
  const checks: IntegrityCheck[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const ruleId = parts[i].trim();
    const sql = parts[i + 1].replace(/;+\s*$/, '').trim();
    if (sql) checks.push({ ruleId, sql });
  }
  return checks;
}

export function loadIntegrityChecksSync(file = CHECK_FILE): IntegrityCheck[] {
  return parseIntegrityChecks(readFileSync(file, 'utf8'));
}

export async function loadIntegrityChecks(file = CHECK_FILE): Promise<IntegrityCheck[]> {
  return parseIntegrityChecks(await readFile(file, 'utf8'));
}
