import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { MAP_TRANSFORM_ANCHORS, transformMapCoordinate } from '../../src/lib/map-coordinate-transform.js';

const root = process.cwd();
const component = fs.readFileSync(path.join(root, 'src/components/InteractiveMap.astro'), 'utf8');

function assert(condition, message) {
  if (!condition) {
    console.error(`[map:visual-integration] ${message}`);
    process.exit(1);
  }
}

assert(component.includes('if (!Number.isFinite(totalWeight)) return { x: clamp01(sourceX + dx), y: clamp01(sourceY + dy) };'), 'client exact-anchor transform fallback is missing');
assert(component.includes('data-chest-render-limited') || component.includes('chestRenderLimited'), 'chest render limit must be observable');
assert(!component.includes('visibleChestMarkers.slice(0, 250)'), 'silent 250 chest cap still exists');
assert(component.includes('original_x: marker.x') && component.includes('original_y: marker.y'), 'chest original coordinates are not preserved in render layer');

const mismatches = [];
for (const anchor of MAP_TRANSFORM_ANCHORS) {
  const point = transformMapCoordinate(anchor.old_x, anchor.old_y, anchor.region);
  const distance = Math.hypot(point.x - anchor.new_x, point.y - anchor.new_y);
  if (distance > 0.000001) mismatches.push({ marker_id: anchor.marker_id, distance });
}

assert(mismatches.length === 0, `shared transform no longer maps anchors exactly: ${JSON.stringify(mismatches.slice(0, 5))}`);

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/data/map/chests/manifest.json'), 'utf8'));
assert(manifest.total_published === 1484, `chest total changed: ${manifest.total_published}`);

const markerData = JSON.parse(fs.readFileSync(path.join(root, 'src/data/map-markers.json'), 'utf8'));
assert(markerData.markers.length === 71, `base marker total changed: ${markerData.markers.length}`);
assert(markerData.markers.length + manifest.total_published === 1555, 'total marker count changed');
assert(fs.existsSync(path.join(root, 'public/map/orbis-atlas-v1.svg')), 'rollback SVG is missing');
assert(fs.existsSync(path.join(root, 'public/map/base-map-candidate-v2.webp')), 'optimized WebP base map is missing');
assert(fs.existsSync(path.join(root, 'public/map/base-map-candidate-v2.png')), 'PNG fallback base map is missing');
assert(fs.statSync(path.join(root, 'public/map/base-map-candidate-v2.png')).size <= 1024 * 1024, 'PNG fallback base map exceeds 1 MiB');

const atlas = fs.readFileSync('public/map/orbis-atlas-v3.svg', 'utf8');
assert(atlas.includes('viewBox="0 0 1000 680"'), 'atlas must use the 25:17 projection');
const chests = manifest.regions.flatMap(({ chunk }) =>
  JSON.parse(fs.readFileSync(path.join('public/data/map/chests', chunk), 'utf8')).markers);
const plotted = [...markerData.markers, ...chests].map(({ id, region, x, y }) => ({
  id, point: transformMapCoordinate(x, y, region),
}));
const allIds = plotted.map(m => m.id).sort().join('\n');
const castle = chests.filter(m => m.chunk_key === 'orbis-castle-approach' && m.subtype === 'LEGENDARY_CHEST');
assert(castle.length === 10, 'castle chest fixture changed');

for (const route of ['map', 'ja/map']) {
  const html = fs.readFileSync(path.join('dist', route, 'index.html'), 'utf8');
  for (const snippet of ['/map/orbis-atlas-v3.svg', 'data-chest-grade', 'data-map-action="only"', 'data-results', '661629802033186787', '671762808035082378', '697652884114767907']) {
    assert(html.includes(snippet), route + ' missing ' + snippet);
  }
  // Use the built client helper, including the case of two types at the same point.
  const source = html.match(/function groupMarkers\([\s\S]+?\n      }/)?.[0];
  assert(source, 'the map must retain numbered groups');
  const groupMarkers = vm.runInNewContext('(' + source + ')');
  for (const width of [288, 356, 880]) {
    for (const zoom of [1, 1.6, 2.5, 5, 8]) {
      const groups = groupMarkers(plotted, width * zoom, width * .68 * zoom, width < 560 ? 36 : 32);
      const ids = groups.flatMap(g => g.members.map(m => m.id)).sort().join('\n');
      assert(ids === allIds, route + ' lost or duplicated a pin at ' + width + 'px / ' + zoom);
      assert(groups.some(g => g.members.filter(m => m.id.endsWith(':seagull-village')).length === 2),
        'both Seagull Village landmarks must be accessible in one group');
    }
  }
}
console.log('[map:visual-integration] shared projection and 1,555 markers passed in 30 layouts');
