import { readFileSync, writeFileSync } from 'node:fs';

const bodies = [
  ['assets/male-base-mesh-base_male.glb', 'model-data.js'],
  ['assets/female-base-mesh-base_female.glb', 'female-model-data.js'],
];

for (const [model, script] of bodies) {
  const encoded = readFileSync(model).toString('base64');
  writeFileSync(script, `/* Generated from the bundled CC0 GLB so the realistic model also loads from file://. */\nwindow.INK_ATLAS_MODEL_BASE64="${encoded}";\n`);
  console.log(`Generated ${script} from ${model}`);
}
