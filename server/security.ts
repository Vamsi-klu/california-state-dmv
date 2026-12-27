import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

/* ---------- Passwords: scrypt, 64 MB per hash, unique salt ---------- */

const N = 2 ** 16
const R = 8
const P = 1
const KEYLEN = 32

const derive = (password: string, salt: Buffer, n: number, r: number, p: number, len: number): Promise<Buffer> =>
  new Promise((ok, fail) => scrypt(password.normalize('NFKC'), salt, len, { N: n, r, p, maxmem: 256 * n * r }, (e, key) => (e ? fail(e) : ok(key))))

export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16)
  const key = await derive(password, salt, N, R, P, KEYLEN)
  return ['scrypt', N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$')
}

export const checkPassword = async (password: string, stored: string): Promise<boolean> => {
  const [kind, n, r, p, salt, key] = stored.split('$')
  const numN = Number(n), numR = Number(r), numP = Number(p)
  if (kind !== 'scrypt' || !salt || !key || !Number.isInteger(numN) || !Number.isInteger(numR) || !Number.isInteger(numP) || numN < 2 || numR < 1 || numP < 1) return false
  const want = Buffer.from(key, 'base64url')
  const got = await derive(password, Buffer.from(salt, 'base64url'), numN, numR, numP, want.length)
  return timingSafeEqual(got, want)
}

/** True when a stored password hash is easier to guess than the ones made now, so a login replaces it. A stronger one is never weakened. */
export const needsRehash = (stored: string): boolean => {
  const [kind, n, r, p] = stored.split('$')
  return kind !== 'scrypt' || !(Number(n) * Number(r) * Number(p) >= N * R * P)
}

/** Used when the username does not exist, so a wrong name takes as long as a wrong password. Precomputed so cold starts do not hash twice. */
const DECOY = 'scrypt$65536$8$1$05gDLuT66FAF0BeqmdJMng$aiLn-ZZjlK2lkY1i5o3AqUhaRENOnfOzxm697qNdqVY'
export const wasteTime = async (password: string): Promise<false> => {
  await checkPassword(password, DECOY)
  return false
}

/* ---------- Rules for names and passwords ---------- */

const COMMON = ['password', 'passw0rd', '1234567890', '123456789', '0123456789', 'qwertyuiop', 'qwerty', 'iloveyou', 'letmein', 'welcome', 'abc123', '1q2w3e4r', 'admin', 'california', 'driving', 'permit']

export const usernameProblem = (u: string): string | null => {
  if (u.length < 3 || u.length > 30) return 'Use 3 to 30 characters for your username.'
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(u)) return 'Usernames can have letters, numbers, dots, dashes and underscores, and start with a letter or number.'
  return null
}

export const passwordProblem = (p: string, username: string): string | null => {
  if (p.length < 10) return 'Use at least 10 characters for your password.'
  if (p.length > 200) return 'Use at most 200 characters for your password.'
  const low = p.toLowerCase()
  if (username.length >= 3 && low.includes(username.toLowerCase())) return 'Your password should not contain your username.'
  if (new Set(p).size < 5) return 'That password is too easy to guess. Mix more characters.'
  /* A common word with a little decoration is still easy to guess. */
  const bare = low.replace(/[^a-z0-9]/g, '')
  if (COMMON.some((c) => bare.includes(c) && bare.length - c.length < 5)) return 'That password is too easy to guess. Try three or four random words.'
  return null
}

/* ---------- Tokens and codes ---------- */

export const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex')
export const newToken = (): string => randomBytes(32).toString('base64url')

/** 100 random bits, written as five groups of four without look-alike letters. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const newRecoveryCode = (): string => {
  const chars = [...randomBytes(20)].map((b) => ALPHABET[b & 31]).join('')
  return chars.match(/.{4}/g)!.join('-')
}
export const recoveryKey = (code: string): string =>
  sha256(code.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'))

export const sameText = (a: string, b: string): boolean => {
  const x = Buffer.from(sha256(a)); const y = Buffer.from(sha256(b))
  return timingSafeEqual(x, y)
}

/** Addresses are only ever stored scrambled, and only for a day. */
export const scramble = (s: string): string => createHmac('sha256', sha256(`attempts:${process.env.DATABASE_URL ?? 'local'}`)).update(s).digest('hex').slice(0, 32)
