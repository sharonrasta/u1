# What is in this folder, and where it comes from

This is a trial page: a slicer for the Snapmaker U1 that runs in the browser of a phone. It is not made by Snapmaker, and
"Snapmaker" is the name of its owner. It comes without any warranty.

The folder as a whole is free software under the GNU Affero General Public License, version 3 (see `LICENSE`).
What the browser gets is the source itself, except for the parts below.

| File | What it is |
| --- | --- |
| `index.html`, `try.css`, `try.js`, `model.js`, `memory.js`, `sw.js`, `slicer/worker.js`, `slicer/project.js`, `slicer/gcode.js` | The page. Copyright (C) 2026 sharonrasta, AGPL-3.0 |
| `slicer/orca-engine.js`, `slicer/orca-engine.wasm.gz` | Snapmaker Orca 2.4.3, built for browsers by the project Cloud Slicer, AGPL-3.0 |
| `slicer/presets.json` | The settings of the U1 with its 0.4 mm nozzle, from Snapmaker Orca 2.4.1, AGPL-3.0 |
| `sample.3mf` | The sample model, made by `tools/sample.mjs`, AGPL-3.0 |
| `google-sans-*.woff2` | Google Sans, SIL Open Font License 1.1 (see `licenses.txt`) |

## The slicer and its source

The two files are taken unchanged from the release `engine-builds` of https://github.com/nissy34/cloud-slicer, archive
`v1-6.0.12-4e2cec3ab81a-6826d0ce013b254e`. Only `orca-engine.wasm` was packed with gzip to make the download smaller.

| | SHA-256 |
| --- | --- |
| the archive | `8ed6f7fe2621f860ea87d94b585fc16259bf1b61c3472590d692a0211b9c5497` |
| `orca-engine.js` | `93d55b398b2dc8bb74bd3db3fa7d358cd70fa52719b4d040d93874d4b8625718` |
| `orca-engine.wasm`, unpacked | `b1dae8865c3b53bb0bd864e2918972c354a1dd5dc6fe4530fa5deafa2082ddf4` |

Their complete source, with the scripts that build them and the libraries that they fetch:

- Cloud Slicer, commit `c6b0397bec861f56fe16a7fd9c0651c0b654a2ba`:
  https://github.com/nissy34/cloud-slicer/tree/c6b0397bec861f56fe16a7fd9c0651c0b654a2ba (how to build: `engine/README.md`, with Emscripten 6.0.12)
- Snapmaker Orca 2.4.3, commit `4e2cec3ab81a332c18b27d05e69ddbc63438189a`:
  https://github.com/Snapmaker/OrcaSlicer/tree/4e2cec3ab81a332c18b27d05e69ddbc63438189a

Snapmaker Orca is based on OrcaSlicer, which is based on Bambu Studio by Bambu Lab, PrusaSlicer by Prusa Research, and
Slic3r by Alessandro Ranellucci and the RepRap community.

## The settings

`slicer/presets.json` was made by `tools/presets.mjs` out of `resources/profiles` in Snapmaker Orca 2.4.1, commit
`bac6fd5c1e1c23ddf057cf6471ba4ed7ed621c4c`:
https://github.com/Snapmaker/OrcaSlicer/tree/bac6fd5c1e1c23ddf057cf6471ba4ed7ed621c4c/resources/profiles.
Only the U1 with its 0.4 mm nozzle was taken, and nothing in its settings was changed.

## Making the files again

```
node tools/sample.mjs sample.3mf
node tools/presets.mjs <Snapmaker Orca 2.4.1>/resources/profiles slicer/presets.json
```
