import type { Request, Response } from 'express'

export function readCookie(request: Request, name: string) {
  const header = request.headers.cookie
  if (!header) {
    return undefined
  }

  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) {
      continue
    }
    const key = part.slice(0, separator).trim()
    if (key === name) {
      return decodeURIComponent(part.slice(separator + 1).trim())
    }
  }
  return undefined
}

export function setSessionCookie(response: Response, name: string, value: string, maxAgeMs: number, secure: boolean) {
  const attributes = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ]
  if (secure) {
    attributes.push('Secure')
  }
  response.setHeader('Set-Cookie', attributes.join('; '))
}

export function clearSessionCookie(response: Response, name: string, secure: boolean) {
  const attributes = [
    `${name}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ]
  if (secure) {
    attributes.push('Secure')
  }
  response.setHeader('Set-Cookie', attributes.join('; '))
}
