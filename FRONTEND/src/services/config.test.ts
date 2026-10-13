import { describe, expect, it } from 'vitest'
import { apiUrl, readApiConfig, resolveAssetUrl } from './config'

describe('readApiConfig', () => {
  it('defaults to the mock API on the same origin', () => {
    expect(readApiConfig({})).toEqual({ mode: 'mock', baseUrl: '' })
    expect(readApiConfig({ VITE_API_MODE: '', VITE_API_BASE_URL: '' })).toEqual({ mode: 'mock', baseUrl: '' })
  })

  it('selects the real backend only when asked, ignoring case and spaces', () => {
    expect(readApiConfig({ VITE_API_MODE: 'http' }).mode).toBe('http')
    expect(readApiConfig({ VITE_API_MODE: ' HTTP ' }).mode).toBe('http')
    expect(readApiConfig({ VITE_API_MODE: 'mock' }).mode).toBe('mock')
  })

  it.each(['https', 'real', 'true', 'backend', 'mocks', '1'])('refuses the mistyped mode %j instead of choosing one for you', (mode) => {
    expect(() => readApiConfig({ VITE_API_MODE: mode })).toThrow(/Invalid VITE_API_MODE/)
  })

  it('normalises the backend origin', () => {
    expect(readApiConfig({ VITE_API_MODE: 'http', VITE_API_BASE_URL: 'https://api.example.com/' }).baseUrl).toBe('https://api.example.com')
    expect(readApiConfig({ VITE_API_MODE: 'http', VITE_API_BASE_URL: 'http://localhost:4000' }).baseUrl).toBe('http://localhost:4000')
  })

  it.each([
    ['not a url', /Invalid VITE_API_BASE_URL/],
    ['ftp://api.example.com', /http:\/\/ or https:\/\//],
    ['https://api.example.com/api/v1', /origin only/],
    ['https://api.example.com/?x=1', /origin only/],
    ['https://user:pass@api.example.com', /origin only/],
  ])('rejects the base URL %j', (value, message) => {
    expect(() => readApiConfig({ VITE_API_MODE: 'http', VITE_API_BASE_URL: value })).toThrow(message)
  })

  it('requires https for a remote backend in a production build, but allows localhost', () => {
    expect(() => readApiConfig({ VITE_API_MODE: 'http', VITE_API_BASE_URL: 'http://api.example.com' }, true)).toThrow(/https/)
    expect(readApiConfig({ VITE_API_MODE: 'http', VITE_API_BASE_URL: 'http://api.example.com' }, false).baseUrl).toBe('http://api.example.com')
    expect(readApiConfig({ VITE_API_MODE: 'http', VITE_API_BASE_URL: 'http://localhost:4000' }, true).baseUrl).toBe('http://localhost:4000')
  })
})

describe('URL helpers', () => {
  it('builds /api/v1 URLs, relative when there is no base', () => {
    expect(apiUrl('', '/auth/me')).toBe('/api/v1/auth/me')
    expect(apiUrl('https://api.example.com', '/donations')).toBe('https://api.example.com/api/v1/donations')
  })

  it('points site-relative photo links at the backend origin, and leaves absolute links alone', () => {
    expect(resolveAssetUrl('', '/api/v1/photos/abc')).toBe('/api/v1/photos/abc')
    expect(resolveAssetUrl('https://api.example.com', '/api/v1/photos/abc')).toBe('https://api.example.com/api/v1/photos/abc')
    expect(resolveAssetUrl('https://api.example.com', 'https://cdn.example.com/x.jpg')).toBe('https://cdn.example.com/x.jpg')
    expect(resolveAssetUrl('https://api.example.com', '//evil.example/x.jpg')).toBe('//evil.example/x.jpg')
    expect(resolveAssetUrl('https://api.example.com', '/assets/hero.jpg')).toBe('https://api.example.com/assets/hero.jpg')
  })
})
