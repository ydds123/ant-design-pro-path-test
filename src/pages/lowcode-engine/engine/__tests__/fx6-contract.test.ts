import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../../../../..');

function readText(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf-8');
}

describe('FX6 验收 5：引擎副本与契约 v1.4.1 逐字一致', () => {
  it('engine/types.ts 与 contracts/types.ts 逐字一致', () => {
    expect(readText('src/pages/lowcode-engine/engine/types.ts')).toBe(
      readText('docs/lowcode-engine-demo/contracts/types.ts'),
    );
  });

  it('engine/serviceContract.ts 与 contracts/service.ts 逐字一致', () => {
    expect(readText('src/pages/lowcode-engine/engine/serviceContract.ts')).toBe(
      readText('docs/lowcode-engine-demo/contracts/service.ts'),
    );
  });

  it('不再有「待 Claude 确认」注释', () => {
    for (const path of [
      'src/pages/lowcode-engine/engine/types.ts',
      'src/pages/lowcode-engine/engine/serviceContract.ts',
    ]) {
      expect(readText(path)).not.toContain('待 Claude 确认');
    }
  });
});
