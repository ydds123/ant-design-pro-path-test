import { copyFileSync } from 'node:fs';

copyFileSync(
  'e:/claude-code/项目开发/浙能/AI视频报警/AI视频报警规则_PRD框架.md',
  'src/prd/ai-video-alarm-rule/PRD.md',
);
console.log('✓ PRD 已同步到 src/prd/ai-video-alarm-rule/PRD.md');
