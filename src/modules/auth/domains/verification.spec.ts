import { expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { AuthService } from './auth.service.js';

it.each(['', 'hmac-sha256:'])('checks verification codes with prefix "%s"', async (prefix) => {
    const email = 'test@example.com';
    const digest = createHmac('sha256', 'test').update(email + '1234').digest('hex');
    const update = vi.fn();
    const query = {
        select: vi.fn().mockReturnThis(),
        first: async () => ({
            verificationCode: prefix + digest,
            verificationCodeExpiresAt: new Date(Date.now() + 60000),
            verificationAttempts: 0,
        }),
        update,
    };
    const prisma = { db: { orm: { public: { User: { whereUnique: () => query } } } } };
    const service = Reflect.construct(AuthService, [prisma, { getOrThrow: () => 'test' }, { sign: vi.fn().mockReturnValue('test-token') }]);
    await expect(service.verifyCode(email, '1234')).resolves.toMatchObject({ access_token: 'test-token' });
    expect(update).not.toHaveBeenCalled();
    await expect(service.verifyCode(email, '5678')).rejects.toThrow('Invalid verification code');
    expect(update).toHaveBeenCalledWith({ verificationAttempts: 1 });
});
