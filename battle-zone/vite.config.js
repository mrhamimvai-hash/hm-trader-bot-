import fs from 'node:fs';
export default { base: './', build: { chunkSizeWarningLimit: 1200 }, define: { __VERSION__: JSON.stringify(JSON.parse(fs.readFileSync('package.json', 'utf8')).version) } };
