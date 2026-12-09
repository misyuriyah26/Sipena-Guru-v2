import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(uid: string, email?: string) {
  try {
    const now = new Date();
    const [user] = await db
      .insert(users)
      .values({ uid, email: email ?? null, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: email ?? null, updatedAt: now },
      })
      .returning();

    return user;
  } catch (error) {
    throw new Error(`Failed to upsert user ${uid}`, { cause: error });
  }
}
