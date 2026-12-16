import type { Output } from '../registry/registry.types';

const REF = /\{\{\s*([a-z][a-z0-9_]*)\.([A-Za-z0-9_]+)\s*\}\}/g;

export function substitute(text: string, outputs: Map<string, Output>): string {
  return text.replace(REF, (_match, id: string, key: string) => {
    const output = outputs.get(id);

    if (!output || !Object.hasOwn(output, key) || output[key] == null)
      throw new Error(`Missing value for {{${id}.${key}}}`);
    return String(output[key]);
  });
}
