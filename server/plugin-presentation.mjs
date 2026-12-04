import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

// Optional author-facing metadata is separate from the executable package snapshot.
export function normalizePluginPresentation(raw) {
  const label = value => typeof value === 'string' ? value.trim().slice(0, 450) : '';
  const groups = Array.isArray(raw?.parameterGroups) ? raw.parameterGroups : [];
  return {
    description: label(raw?.description),
    parameterGroups: groups.slice(0, 30).map(group => ({
      name: label(group?.name),
      fields: (Array.isArray(group?.fields) ? group.fields : []).slice(0, 80)
        .map(field => ({name: label(field?.name), detail: label(field?.detail)})).filter(field => field.name)
    })).filter(group => group.fields.length)
  };
}

export async function readPluginPresentation(folder) {
  try {
    return normalizePluginPresentation(JSON.parse(await readFile(join(folder, 'presentation.json'), 'utf8')));
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return {};
    throw error;
  }
}
