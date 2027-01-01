import { beforeEach, describe, expect, it } from 'vitest'
import { getStoredLocalSession, localSignIn, localSignOut, localSignUp } from './localAuth'

describe('localAuth', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('starts signed out with no stored session', () => {
    expect(getStoredLocalSession()).toBeNull()
  })

  it('creates an account, signs in immediately, and persists session', () => {
    const result = localSignUp('  Aria Builder  ', 'Aria@Example.COM ', 'StrongPass123!')
    expect(result.error).toBeNull()
    expect(result.session?.user.email).toBe('aria@example.com')
    expect(result.session?.user.user_metadata.display_name).toBe('Aria Builder')
    expect(getStoredLocalSession()?.user.email).toBe('aria@example.com')
  })

  it('rejects duplicate email addresses (case-insensitive)', () => {
    localSignUp('Aria', 'aria@example.com', 'StrongPass123!')
    const dup = localSignUp('Aria 2', 'ARIA@example.com', 'AnotherPass123!')
    expect(dup.session).toBeNull()
    expect(dup.error).toMatch(/already exists/i)
  })

  it('signs out without deleting the account and signs back in with email + password', () => {
    localSignUp('Aria', 'aria@example.com', 'StrongPass123!')
    localSignOut()
    expect(getStoredLocalSession()).toBeNull()

    const badPass = localSignIn('aria@example.com', 'WrongPassword!')
    expect(badPass.session).toBeNull()
    expect(badPass.error).toMatch(/incorrect/i)

    const good = localSignIn('ARIA@EXAMPLE.COM', 'StrongPass123!')
    expect(good.error).toBeNull()
    expect(good.session?.user.email).toBe('aria@example.com')
    expect(good.session?.user.user_metadata.display_name).toBe('Aria')
    expect(getStoredLocalSession()?.user.email).toBe('aria@example.com')
  })
})
