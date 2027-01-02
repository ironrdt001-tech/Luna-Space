import { describe, expect, it } from 'vitest'
import { extractJwtClientId, isOAuthClientRequest } from './oauth-guard'

function makeJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')
  return `${encode({ alg: 'ES256', typ: 'JWT' })}.${encode(payload)}.sig`
}

describe('oauth-guard', () => {
  it('detects OAuth client JWTs with non-empty client_id', () => {
    const header = `Bearer ${makeJwt({ sub: 'u1', role: 'authenticated', client_id: 'mcp-123' })}`
    expect(extractJwtClientId(header)).toBe('mcp-123')
    expect(isOAuthClientRequest(header)).toBe(true)
  })

  it('allows normal user JWTs without client_id', () => {
    const header = `Bearer ${makeJwt({ sub: 'u1', role: 'authenticated' })}`
    expect(extractJwtClientId(header)).toBeNull()
    expect(isOAuthClientRequest(header)).toBe(false)
  })

  it('treats empty/whitespace client_id or malformed tokens as null', () => {
    expect(isOAuthClientRequest(`Bearer ${makeJwt({ sub: 'u1', client_id: '   ' })}`)).toBe(false)
    expect(isOAuthClientRequest(`Bearer ${makeJwt({ sub: 'u1', client_id: null })}`)).toBe(false)
    expect(isOAuthClientRequest('Bearer not-a-jwt')).toBe(false)
    expect(isOAuthClientRequest(null)).toBe(false)
  })
})
