// Bộ so khớp dockerignore theo đúng luật của moby/patternmatcher: mẫu sau thắng mẫu trước,
// một mẫu khớp thư mục cha thì khớp cả file bên trong. Dùng chung cho test build context và Dockerfile.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export type Rule = { exclusion: boolean; re: RegExp };

export function parseDockerignore(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const exclusion = line.startsWith('!');
    if (exclusion) line = line.slice(1).trim();
    line = line.replace(/\/+$/, '').replace(/^\/+/, '').replace(/\/\.\//g, '/');
    let re = '^';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === '*') {
        if (line[i + 1] === '*') {
          i++;
          if (line[i + 1] === '/') i++;
          re += i + 1 >= line.length ? '.*' : '(.*/)?';
        } else re += '[^/]*';
      } else if (ch === '?') re += '[^/]';
      else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
    rules.push({ exclusion, re: new RegExp(re + '$') });
  }
  return rules;
}

export function excluded(rules: Rule[], file: string): boolean {
  const parts = file.split('/');
  let matched = false;
  for (const rule of rules) {
    if (rule.exclusion !== matched) continue;
    let match = rule.re.test(file);
    for (let i = 1; !match && i < parts.length; i++) match = rule.re.test(parts.slice(0, i).join('/'));
    if (match) matched = !rule.exclusion;
  }
  return matched;
}

export async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (['node_modules', '.local'].includes(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else out.push(full);
  }
  return out;
}

// Các file trong docs/ mà runtime đọc theo đường dẫn cố định (src/pins.ts và src/runtime/**).
// Đường ghép động (`'docs/agent/' + path` trong agent-provider.ts) chỉ dùng tên đã đọc trực tiếp ở chỗ khác.
export async function runtimeDocs(root: string): Promise<string[]> {
  const sources = [join(root, 'finweave-backend/src/pins.ts'), ...(await walk(join(root, 'finweave-backend/src/runtime')))];
  const needed = new Set<string>();
  for (const source of sources) {
    for (const m of (await readFile(source, 'utf8')).matchAll(/docs\/[\w./-]+\.(?:json|md)/g)) needed.add(m[0]);
  }
  return [...needed].sort();
}
