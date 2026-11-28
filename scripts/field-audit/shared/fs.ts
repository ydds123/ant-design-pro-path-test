import fs from 'node:fs';
import path from 'node:path';

export const projectRoot = path.resolve(__dirname, '..', '..', '..');

export const resolveProjectPath = (relativePath: string) =>
  path.resolve(projectRoot, relativePath);

export const ensureDir = (dirPath: string) => {
  fs.mkdirSync(dirPath, { recursive: true });
};

export const readText = (relativePath: string) => {
  return fs.readFileSync(resolveProjectPath(relativePath), 'utf8');
};

export const writeText = (absolutePath: string, content: string) => {
  ensureDir(path.dirname(absolutePath));
  fs.writeFileSync(absolutePath, content, 'utf8');
};
