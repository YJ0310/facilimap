import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  CAMPUS_3D_WAYPOINTS,
  PRESET_3D_ROUTES,
  STATIC_3D_FACILITY_NODES,
  findRouteToFacility,
  findShortest3DPath,
} from '../js/floorplan3dData.js';

function extractFloors(htmlPath) {
  const html = readFileSync(new URL(htmlPath, import.meta.url), 'utf8');
  const match = html.match(/const FLOORS = (\{[\s\S]*?\n    \});/);
  assert.ok(match, `Could not find FLOORS definition in ${htmlPath}`);
  return JSON.parse(JSON.stringify(vm.runInNewContext(`(${match[1]})`)));
}

function rectsOverlap(a, b) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

test('T52 FLOORS geometry in frontend/3d-floorplan.html and root prototype are synced and overlap-free', () => {
  const mainFloors = extractFloors('../3d-floorplan.html');
  const rootFloors = extractFloors('../../facilimap_3d_floorplan.html');
  assert.deepEqual(mainFloors, rootFloors);

  for (const [fk, fl] of Object.entries(mainFloors)) {
    const rooms = fl.rooms;
    for (let i = 0; i < rooms.length; i++) {
      const a = rooms[i];
      assert.ok(a.x2 > a.x1 && a.y2 > a.y1, `${fk} room ${a.name} has invalid dimensions`);
      for (let j = i + 1; j < rooms.length; j++) {
        const b = rooms[j];
        // Allow open courtyard/pondok overlap inside B1 courtyard
        if (fk === 'B1' && (a.code === 'COURTYARD' || b.code === 'COURTYARD')) continue;
        assert.equal(
          rectsOverlap(a, b),
          false,
          `${fk} overlap between ${a.name} (${a.code}) and ${b.name} (${b.code})`
        );
      }
    }
  }
});

test('T52 B1-A1 link, B3-A2 bridge, and vertical stair/lift shafts align cleanly', () => {
  const floors = extractFloors('../3d-floorplan.html');

  const b1Link = floors.B1.rooms.find((r) => r.code === 'B1 LINK');
  const a1Link = floors.A1.rooms.find((r) => r.code === 'A1 LINK');
  assert.ok(b1Link && a1Link);
  assert.equal(b1Link.x2, 46);
  assert.equal(a1Link.x1, 56);

  const b3Bridge = floors.B3.rooms.find((r) => r.bridgeTo === 'A2');
  const b3Landing = floors.B3.rooms.find((r) => r.code === 'LANDING');
  const b3EastStairs = floors.B3.rooms.find((r) => r.code === 'B-EAST');
  const a2Landing = floors.A2.rooms.find((r) => r.code === 'A2 LINK');
  const a2WestStairs = floors.A2.rooms.find((r) => r.code === 'A-WEST');
  assert.ok(b3Bridge && b3Landing && b3EastStairs && a2Landing && a2WestStairs);

  // B3 bridge connects flush to B3 landing and aligns vertically in Y with A2 bridge landing
  assert.equal(b3Bridge.x1, b3Landing.x2);
  assert.ok(b3Bridge.y1 < a2Landing.y2 && b3Bridge.y2 > a2Landing.y1);
  // Media/landing stairs sit directly south of each bridge landing
  assert.ok(b3EastStairs.y2 <= b3Landing.y1);
  assert.ok(a2WestStairs.y2 <= a2Landing.y1);

  // Block B vertical core stairs overlap in plan XY across B1, B2, B3
  const b1Core = floors.B1.rooms.find((r) => r.code === 'B-CORE');
  const b2Core = floors.B2.rooms.find((r) => r.code === 'B-CORE');
  const b3Core = floors.B3.rooms.find((r) => r.code === 'B-CORE');
  assert.ok(rectsOverlap(b1Core, b2Core) && rectsOverlap(b2Core, b3Core));

  // Block B Lift aligns vertically across B2 and B3
  const b2Lift = floors.B2.rooms.find((r) => r.code === 'B-LIFT');
  const b3Lift = floors.B3.rooms.find((r) => r.code === 'B-LIFT');
  assert.ok(rectsOverlap(b2Lift, b3Lift));
});

test('T53 static facility nodes and routing waypoints align with T52 floor slabs and resolve all routes', () => {
  const floors = extractFloors('../3d-floorplan.html');

  for (const node of STATIC_3D_FACILITY_NODES) {
    if (node.floorKey === 'OUTDOOR') continue;
    const slab = floors[node.floorKey].slab;
    assert.ok(
      node.x >= slab.x1 && node.x <= slab.x2 && node.y >= slab.y1 && node.y <= slab.y2,
      `Node ${node.facility_id} (${node.name}) at (${node.x}, ${node.y}) is outside ${node.floorKey} slab`
    );
    const wp = CAMPUS_3D_WAYPOINTS[node.waypointId];
    assert.ok(wp && wp.floorKey === node.floorKey, `Missing/mismatched waypoint for ${node.seedId}`);
  }

  for (const preset of PRESET_3D_ROUTES) {
    const route = findRouteToFacility(preset.startId, preset.facilityId);
    assert.equal(route.found, true, `Preset route ${preset.id} failed`);
    assert.ok(route.steps.length >= 2);
  }

  // Verify cross-block low-floor link route and skybridge route both resolve
  const lowLink = findShortest3DPath('b1-link', 'a1-link');
  assert.equal(lowLink.found, true);
  assert.deepEqual(lowLink.floorsVisited, ['B1', 'A1']);

  const skyRoute = findShortest3DPath('b3-bridge', 'a2-toilet');
  assert.equal(skyRoute.found, true);
  assert.deepEqual(skyRoute.floorsVisited, ['B3', 'A2']);
});
