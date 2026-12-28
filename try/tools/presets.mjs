// Made slicer/presets.json: the settings of the Snapmaker U1 with its 0.4 mm nozzle, out of the source of Snapmaker Orca.
//   node tools/presets.mjs <resources/profiles of Snapmaker Orca v2.4.1> slicer/presets.json
// Kept are this printer, its qualities, its materials, and what these are made from. The slicer reads the same files on a
// computer, only more of them. Nothing in them is changed.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [root, out] = process.argv.slice(2);
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8').replace(/^\uFEFF/, ''));
const index = read('Snapmaker.json');
const files = {};
const kept = { machine_list: new Set(), process_list: new Set(), filament_list: new Set() };

const PRINTER = 'Snapmaker U1 (0.4 nozzle)';
const preset = (list, name) => read(`Snapmaker/${index[list].find((e) => e.name === name).sub_path}`);
/** What one of the files says, or else what it is made from says. */
const says = (list, name, key) => {
  const p = preset(list, name);
  return p[key] ?? (p.inherits ? says(list, p.inherits, key) : undefined);
};
/** One of the files, and everything it is made from. */
const take = (list, name) => {
  const entry = index[list].find((e) => e.name === name);
  if (!entry || kept[list].has(name)) return;
  kept[list].add(name);
  files[`Snapmaker/${entry.sub_path}`] = preset(list, name);
  if (preset(list, name).inherits) take(list, preset(list, name).inherits);
};
take('machine_list', PRINTER);
for (const list of ['process_list', 'filament_list']) for (const { name } of index[list]) if (preset(list, name).instantiation === 'true' && says(list, name, 'compatible_printers')?.includes(PRINTER)) take(list, name);

const models = index.machine_model_list.filter((m) => m.name === 'Snapmaker U1');
for (const m of models) files[`Snapmaker/${m.sub_path}`] = { ...read(`Snapmaker/${m.sub_path}`), nozzle_diameter: '0.4' };
files['Snapmaker.json'] = { ...index, machine_model_list: models };
for (const [list, names] of Object.entries(kept)) files['Snapmaker.json'][list] = index[list].filter((e, i, all) => names.has(e.name) && all.findIndex((x) => x.name === e.name) === i);

writeFileSync(out, JSON.stringify({ version: index.version, files }));
console.log(Object.keys(files).length, 'files:', Object.entries(kept).map(([list, names]) => `${list} ${names.size}`).join(', '));
