import { readFileSync } from 'node:fs';

export function loadPlatform(relativePath, platform, bindings, exports) {
  const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  let enabled = true;
  const code = source.split('\n').filter(line => {
    const start = line.match(/\/\/ #ifdef (\S+)/);
    if (start) { enabled = start[1] === platform; return false; }
    if (line.includes('// #endif')) { enabled = true; return false; }
    return enabled && !line.startsWith('import ');
  }).join('\n').replaceAll('import.meta.env', 'buildEnv').replaceAll('export default ', 'const controller = ').replaceAll('export ', '');
  return new Function(...Object.keys(bindings), code + '\nreturn {' + exports.join(',') + '};')(...Object.values(bindings));
}
