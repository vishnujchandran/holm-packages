import { at, visitor, people, until, ok, finish } from '../../../scripts/browser.mjs'

const [{ session }] = people('memos')
const page = await visitor('memos', session)
await page.goto(at('memos'))
await until(() => page.locator('body').isVisible(), 'loads Memos shell')

const result = await page.evaluate(async () => {
  const post = async (path, body) => {
    const response = await fetch(path, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`${path} ${response.status}: ${text}`)
    return text ? JSON.parse(text) : {}
  }
  const session = await fetch('/api/holm/session', { credentials: 'include' }).then((response) => response.json())
  const memo = await post('/api/holm/memos:create', { memo: { content: 'hello from Holm Memos #test', visibility: 'PRIVATE' } })
  const updated = await post('/api/holm/memos:update', {
    memo: { name: memo.name, content: 'hello edited from Holm Memos #test' },
    updateMask: ['content'],
  })
  const listed = await post('/api/holm/memos:list', { filter: 'content.contains("edited")', pageSize: 10 })
  const reaction = await post('/api/holm/memos/reactions:upsert', { parent: memo.name, reaction: { reactionType: '👍' } })
  const reactions = await post('/api/holm/memos/reactions:list', { parent: memo.name })
  await post('/api/holm/memos/relations:set', { name: memo.name, relations: [{ relatedMemo: { name: memo.name }, type: 'REFERENCE' }] })
  const relations = await post('/api/holm/memos/relations:list', { parent: memo.name })
  const share = await post('/api/holm/memos/shares:create', { parent: memo.name, memoShare: {} })
  const shared = await post('/api/holm/memos/shares:get', { shareToken: share.name.split('/').pop() })
  const spaces = await post('/api/holm/spaces:list', {})
  await post('/api/holm/memos:delete', { name: memo.name })
  return {
    signedIn: Boolean(session.user?.name),
    created: Boolean(memo.name),
    updated: updated.content === 'hello edited from Holm Memos #test',
    listed: listed.memos.some((row) => row.name === memo.name),
    reaction: Boolean(reaction.name) && reactions.reactions.length === 1,
    relation: relations.relations.length === 1,
    shared: shared.name === memo.name,
    space: spaces.spaces[0]?.name === 'spaces/personal',
  }
})

ok(result.signedIn, 'uses Holm session')
ok(result.created, 'creates memo')
ok(result.updated, 'updates memo')
ok(result.listed, 'lists memo')
ok(result.reaction, 'stores reaction')
ok(result.relation, 'stores relation')
ok(result.shared, 'serves share link')
ok(result.space, 'serves default space')
await finish()
