import { analyzeStlFile } from '../src/lib/mesh/stl-analysis.ts';

const stlPath = process.argv[2] ?? '/demo-assets/meshy-generated-character-figure-sample.stl';
const analysis = await analyzeStlFile(stlPath);

console.log(JSON.stringify(analysis, null, 2));
