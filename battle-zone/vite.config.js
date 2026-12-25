import fs from 'node:fs';
export default { base: './', build: { chunkSizeWarningLimit: 1200 }, define: { __SERVER__: JSON.stringify(process.env.FR_SERVER || JSON.parse(fs.readFileSync('package.json', 'utf8')).server || ''), __VERSION__: JSON.stringify(JSON.parse(fs.readFileSync('package.json', 'utf8')).version) } };
