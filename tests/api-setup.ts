import { hasCopy, memoryDb } from '../server/local'

/** Prepares the test database once. Every test file then starts from that copy in a second or two, instead of all doing the slow part at the same time. */
export default async () => {
  if (process.env.TEST_DATABASE_URL || hasCopy()) return
  const db = await memoryDb() as unknown as { close: () => Promise<void> }
  await db.close()
}
