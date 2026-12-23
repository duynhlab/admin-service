import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api'
import { commandErrorText } from '@/lib/command-error'

describe('commandErrorText', () => {
  it.each([
    ['VERSION_CONFLICT', 'Someone else changed this order since you opened it.'],
    ['INVALID_TRANSITION', "That move is not available from this order's current state (detail)."],
    ['IDEMPOTENCY_CONFLICT', 'This order and version were already resolved to a different outcome.'],
    ['CONFLICT', 'A record with that name already exists (detail).'],
    ['FORBIDDEN', 'Your account is not allowed to run this command.'],
  ])('explains %s and what to do next', (code, start) => {
    expect(commandErrorText(new ApiError(409, code, 'detail'), 'order')).toContain(start)
  })

  it('shows an unknown code with its message', () => {
    expect(commandErrorText(new ApiError(400, 'VALIDATION_ERROR', 'qty must be > 0'))).toBe(
      'qty must be > 0 (VALIDATION_ERROR)',
    )
  })

  it('names the default subject', () => {
    expect(commandErrorText(new ApiError(409, 'VERSION_CONFLICT', 'x'))).toContain('this record')
  })

  it('says nothing changed when the command never reached a service', () => {
    expect(commandErrorText(new TypeError('Failed to fetch'))).toBe(
      'The command did not reach the service — nothing was changed.',
    )
  })
})
