import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownedIds, spriteStates } from './epic.ts';

test('ownedIds maps athena templateIds to lowercased fortnite-api ids', () => {
  const owned = ownedIds({
    a: { templateId: 'AthenaCharacter:cid_028_athena_commando_f' },
    b: { templateId: 'AthenaDance:EID_Floss' },
    c: { templateId: 'Quest:quest_s10_daily' },
  });
  assert.deepEqual(owned, ['cid_028_athena_commando_f', 'eid_floss']);
  assert.ok(owned.includes('CID_028_Athena_Commando_F'.toLowerCase()));
});

test('spriteStates reads sprite variants and mastery from quests', () => {
  const sprites = spriteStates({
    a: { templateId: 'Quest:quest_s43_spritebackbling_parrot', attributes: { quest_state: 'Claimed' } },
    b: { templateId: 'Quest:quest_s43_spritebackbling_parrot_02', attributes: { quest_state: 'Active' } },
    c: { templateId: 'Quest:quest_s43_spritemasterytrack_14', attributes: { quest_state: 'Claimed' } },
    d: { templateId: 'Token:athena_s43_spritemastery_token_parrot', attributes: { level: 1 } },
  });
  assert.deepEqual(sprites, [
    { id: 's43_parrot', season: 43, code: 'parrot', variant: '', variantName: 'Base', mastered: true },
    { id: 's43_parrot_02', season: 43, code: 'parrot', variant: '02', variantName: 'Cursed', mastered: false },
  ]);
});
