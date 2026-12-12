import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { AVATAR_PRESETS, type AckResult, type AuthUser, type AvatarId } from '@pixel-blackjack/shared';

interface StoredAccount {
  userId: string;
  username: string;
  normalizedName: string;
  salt: string;
  passwordHash: Buffer;
  avatar: AvatarId;
}

const VALID_AVATARS = new Set<string>(AVATAR_PRESETS.map((a) => a.id));
const USERNAME_RE = /^[a-zA-Z0-9 _-]+$/;

export class AuthStore {
  private readonly accountsByName = new Map<string, StoredAccount>();
  private readonly accountsById = new Map<string, StoredAccount>();
  private readonly sessions = new Map<string, string>(); // token -> userId

  loginOrRegister(
    rawUsername: string,
    rawPassword: string,
    preferredAvatar?: AvatarId
  ): AckResult<AuthUser> {
    const username = rawUsername.trim();
    if (username.length < 2 || username.length > 16) {
      return { ok: false, error: 'Name must be 2–16 characters.' };
    }
    if (!USERNAME_RE.test(username)) {
      return { ok: false, error: 'Name can only use letters, numbers, spaces, - and _.' };
    }
    if (typeof rawPassword !== 'string' || rawPassword.length < 3 || rawPassword.length > 64) {
      return { ok: false, error: 'Password must be 3–64 characters.' };
    }

    const normalized = username.toLowerCase();
    let account = this.accountsByName.get(normalized);

    if (!account) {
      const salt = randomBytes(16).toString('hex');
      const passwordHash = scryptSync(rawPassword, salt, 32);
      const avatar: AvatarId =
        preferredAvatar && VALID_AVATARS.has(preferredAvatar)
          ? preferredAvatar
          : AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)].id;

      account = {
        userId: `u_${randomBytes(6).toString('hex')}`,
        username,
        normalizedName: normalized,
        salt,
        passwordHash,
        avatar
      };
      this.accountsByName.set(normalized, account);
      this.accountsById.set(account.userId, account);
    } else {
      const candidate = scryptSync(rawPassword, account.salt, 32);
      if (!timingSafeEqual(candidate, account.passwordHash)) {
        return { ok: false, error: 'Wrong password for that username.' };
      }
      if (preferredAvatar && VALID_AVATARS.has(preferredAvatar)) {
        account.avatar = preferredAvatar;
      }
    }

    const token = randomBytes(24).toString('hex');
    this.sessions.set(token, account.userId);

    return {
      ok: true,
      data: {
        userId: account.userId,
        username: account.username,
        avatar: account.avatar,
        token
      }
    };
  }

  resume(token: string): AckResult<AuthUser> {
    if (typeof token !== 'string' || token.length < 16) {
      return { ok: false, error: 'Invalid session.' };
    }
    const userId = this.sessions.get(token);
    if (!userId) {
      return { ok: false, error: 'Session expired. Sign in again.' };
    }
    const account = this.accountsById.get(userId);
    if (!account) {
      this.sessions.delete(token);
      return { ok: false, error: 'Account not found.' };
    }
    return {
      ok: true,
      data: {
        userId: account.userId,
        username: account.username,
        avatar: account.avatar,
        token
      }
    };
  }

  getById(userId: string): { userId: string; username: string; avatar: AvatarId } | null {
    const acc = this.accountsById.get(userId);
    if (!acc) return null;
    return { userId: acc.userId, username: acc.username, avatar: acc.avatar };
  }

  setAvatar(userId: string, avatar: AvatarId): boolean {
    if (!VALID_AVATARS.has(avatar)) return false;
    const acc = this.accountsById.get(userId);
    if (!acc) return false;
    acc.avatar = avatar;
    return true;
  }
}
