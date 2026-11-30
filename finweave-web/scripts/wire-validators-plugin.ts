import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import standaloneCode from 'ajv/dist/standalone/index.js';
import type { Plugin } from 'vite';

const moduleId = 'virtual:finweave-wire-validators';
const contractPath = fileURLToPath(new URL('../src/contracts/api005.generated.json', import.meta.url));

function validatorGroups(paths: Record<string, { post: { operationId: string } }>) {
  const byRoute = new Map<string, string[]>();
  for (const [path, definition] of Object.entries(paths)) {
    const prefix = path.split('/').slice(0, 3).join('/');
    let names = byRoute.get(prefix);
    if (!names) byRoute.set(prefix, names = []);
    names.push(definition.post.operationId);
  }
  const groups: string[][] = [];
  for (const names of byRoute.values()) {
    for (let i = 0; i < names.length; i += 8) {
      groups.push(names.slice(i, i + 8));
    }
  }
  return groups;
}

export function wireValidatorsPlugin(): Plugin {
  return {
    name: 'finweave-wire-validators',
    resolveId(id) {
      if (id === moduleId || id.startsWith(moduleId + '/')) return '\0' + id;
    },
    load(id) {
      if (!id.startsWith('\0' + moduleId)) return;
      this.addWatchFile(contractPath);
      const { revision, contract } = JSON.parse(readFileSync(contractPath, 'utf8'));
      const { schemas: definitions } = contract.components;
      if (id === '\0' + moduleId) {
        const groups = validatorGroups(contract.paths);
        const loaders = groups.flatMap((names, i) => names.map(name =>
          `${JSON.stringify(name)}: () => import(${JSON.stringify(moduleId + '/group-' + i)})`,
        ));
        const operations = Object.fromEntries(
          Object.entries<{ post: { operationId: string } }>(contract.paths).map(([route, { post }]) => {
            const { workspaceId, mutation } = definitions[post.operationId + 'Request'].properties;
            return [post.operationId, {
              route,
              unscoped: workspaceId.type === 'null',
              mutates: mutation.type !== 'null',
            }];
          }),
        );
        return `export { Error as validateError } from '${moduleId}/error';
export const revision = ${JSON.stringify(revision)};
export const operations = ${JSON.stringify(operations)};
export const errorCodes = ${JSON.stringify(definitions.Error.properties.code.enum)};
export const loadValidators = { ${loaders.join(',\n')} };`;
      }
      const group = id.slice(id.lastIndexOf('/') + 1);
      const schemas = group === 'error' ? ['Error'] :
        validatorGroups(contract.paths)[Number(group.slice('group-'.length))]
          .flatMap(name => [name + 'Request', name + 'Reply']);
      const ajv = new Ajv({
        strict: false,
        strictNumbers: true,
        allErrors: true,
        coerceTypes: false,
        removeAdditional: false,
        useDefaults: false,
        inlineRefs: false,
        loopRequired: 8,
        loopEnum: 8,
        code: { source: true, esm: true },
      });
      addFormats(ajv);
      ajv.addSchema({ $id: 'api005', components: contract.components });

      const exports = Object.fromEntries(
        schemas.map(name => [name, 'api005#/components/schemas/' + name]),
      );

      // Ajv emits CommonJS references to runtime helpers even in an ESM module.
      const imports = new Map<string, string>();
      const code = standaloneCode(ajv, exports).replace(/require\("([^"]+)"\)/g, (_, path: string) => {
        if (!imports.has(path)) imports.set(path, 'ajvHelper' + imports.size);
        return imports.get(path)!;
      });
      // Vite dev bọc namespace CJS thành {...exports, default: exports}, còn bản build trả default = exports.default.
      // Chuẩn hóa về đúng object exports để `ajvHelperN.default` (equal, ucs2length) là hàm ở cả hai chế độ.
      const declarations = [...imports].flatMap(([path, name]) => [
        `import * as ${name}Ns from ${JSON.stringify(path)};`,
        `const ${name} = ${name}Ns.default && typeof ${name}Ns.default === 'object' && ${name}Ns.default.__esModule ? ${name}Ns.default : ${name}Ns;`,
      ]);
      return [...declarations, code].join('\n');
    },
  };
}
