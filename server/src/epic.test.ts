import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownedIds } from './epic.ts';

test('ownedIds maps athena templateIds to lowercased fortnite-api ids', () => {
  const owned = ownedIds({
    a: { templateId: 'AthenaCharacter:cid_028_athena_commando_f' },
    b: { templateId: 'AthenaDance:EID_Floss' },
    c: { templateId: 'Quest:quest_s10_daily' },
  });
  assert.deepEqual(owned, ['cid_028_athena_commando_f', 'eid_floss']);
  assert.ok(owned.includes('CID_028_Athena_Commando_F'.toLowerCase()));
});
