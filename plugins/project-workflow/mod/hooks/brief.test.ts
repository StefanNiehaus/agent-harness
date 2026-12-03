import { expect, test } from 'claude-code/testing'

import { clipBrief } from './brief'

test('a brief over the limit is cut to it and says so; a shorter one is whole', async () => {
  expect(clipBrief('abcdef', 4)).toEqual({ text: 'abcd', isCut: true })
  expect(clipBrief('abcd', 4)).toEqual({ text: 'abcd', isCut: false })
})
