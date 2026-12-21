import assert from 'node:assert/strict'
import test from 'node:test'
import {
  cars,
  courses,
  standardCourses,
  difficultyNames,
  glows,
  modes,
  opponents,
  paints,
} from '../src/game/catalog'
import { replayCameras } from '../src/graphics/replayCamera'
import { label, lapsText, playerName, resolveLanguage, setLanguage, t } from '../src/i18n'

test('explicit language overrides the system and invalid preferences fall back safely', () => {
  assert.equal(resolveLanguage(null, 'zh-CN'), 'zh')
  assert.equal(resolveLanguage('invalid', 'zh-Hant-TW'), 'zh')
  assert.equal(resolveLanguage(null, 'fr-FR'), 'en')
  assert.equal(resolveLanguage('zh', 'en-GB'), 'zh')
  assert.equal(resolveLanguage('en', 'zh'), 'en')
})

test('all catalog entries and replay cameras translate without changing the source values', () => {
  const entries = [
    ...cars.flatMap(c => [c.name, c.style]),
    ...courses.flatMap(c => [c.name, c.label]),
    ...standardCourses.map(c => c.dreamHint),
    ...opponents.flatMap(d => [d.name, d.habit, ...('specialty' in d ? [d.specialty.hint] : [])]),
    ...modes.flatMap(m => [m.name, m.desc]),
    ...paints.map(c => c.name),
    ...glows.map(c => c.name),
    ...difficultyNames,
    ...replayCameras,
    '你',
    '个人最佳',
  ]
  setLanguage('en')
  for (const entry of entries) {
    assert.ok(label(entry))
    assert.doesNotMatch(label(entry), /\p{Script=Han}/u, entry)
  }
  assert.equal(playerName('夜行者'), 'Night Rider')
  assert.equal(playerName('阿焰'), '阿焰')
  assert.equal(lapsText(1), '1 lap')
  assert.equal(lapsText(2), '2 laps')
  assert.equal(t('返回', 'Back'), 'Back')
  setLanguage('zh')
  for (const entry of entries) assert.equal(label(entry), entry)
  assert.equal(lapsText(1), '1 圈')
  assert.equal(playerName('夜行者'), '夜行者')
  assert.equal(t('返回', 'Back'), '返回')
})
