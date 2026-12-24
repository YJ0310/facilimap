import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  FACILITY_CATEGORIES_3D,
  STATIC_3D_FACILITY_NODES,
  mergeLiveFacilityStatuses,
} from '../js/floorplan3dData.js';

const require = createRequire(import.meta.url);
const { facilityIds, readFacilities } = require('../../database/seed.cjs');

test('T40: all 14 T12/T13 seed facilities align 1:1 with STATIC_3D_FACILITY_NODES', () => {
  const seedRows = readFacilities();
  assert.equal(seedRows.length, 14);
  assert.equal(STATIC_3D_FACILITY_NODES.length, 14);

  const apiEquivalent = seedRows.map((row) => ({
    facility_id: facilityIds[row.id],
    icon_key: row.category,
    name: row.name,
    building: row.building,
    floor: row.floor,
    opening_hours: row.opening_hours,
    status: row.status,
    last_verified_at: null,
  }));

  const merged = mergeLiveFacilityStatuses(STATIC_3D_FACILITY_NODES, apiEquivalent);
  assert.equal(merged.linkedCount, 14);
  assert.equal(merged.totalStatic, 14);

  for (const row of seedRows) {
    const id = facilityIds[row.id];
    const node = STATIC_3D_FACILITY_NODES.find((n) => n.facility_id === id);
    assert.ok(node, `Missing 3D node for ${row.id} (${id})`);
    assert.equal(node.seedId, row.id);
    assert.equal(node.category, row.category);
    assert.equal(node.building, row.building);
    assert.equal(node.floor, row.floor);
    assert.ok(FACILITY_CATEGORIES_3D[node.category], `Missing category metadata for ${node.category}`);
  }
});

test('T40: master-data-dictionary.md documents all landed T54 ISSUE_REPORT and T23 FACILITY columns', () => {
  const dict = readFileSync(new URL('../../docs/master-data-dictionary.md', import.meta.url), 'utf8');
  for (const col of [
    'last_verified_by',
    'reporter_user_id',
    'reporter_token_hash',
    'custom_location',
    'reported_lat',
    'reported_lng',
    'photo_ref',
  ]) {
    assert.ok(dict.includes(`\`${col}\``), `Missing column ${col} in docs/master-data-dictionary.md`);
  }
});

test('T40: t40-req-sync-findings.md accounts for all 14 facilities and T29 edge range', () => {
  const doc = readFileSync(new URL('../../docs/t40-req-sync-findings.md', import.meta.url), 'utf8');
  for (let id = 1001; id <= 1014; id++) {
    assert.ok(doc.includes(String(id)), `Missing facility ${id} in docs/t40-req-sync-findings.md`);
  }
  assert.ok(doc.includes('9001–9005'));
});
