import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';
import { type BuiltFile, renderServiceWorker } from './service-worker.ts';

const TEMPLATE = new URL('../src/service-worker/sw.template.js', import.meta.url);

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

/** Writes dist/sw.js after the build, precaching every emitted file. */
export function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'health-tracker:service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = isAbsolute(config.build.outDir) ? config.build.outDir : join(config.root, config.build.outDir);
    },
    writeBundle() {
      const files: BuiltFile[] = listFiles(outDir).map((file) => ({
        path: relative(outDir, file).split(sep).join('/'),
        content: readFileSync(file),
      }));
      writeFileSync(join(outDir, 'sw.js'), renderServiceWorker(readFileSync(TEMPLATE, 'utf8'), files));
    },
  };
}
