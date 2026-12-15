import { expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { AuthCryptoService } from '../../infrastructure/services/auth-crypto.service.js';
import { SignupUseCase } from './signup.use-case.js';

it('stores a hashed password and a verifiable code', async () => {
  const input = {
    firstName: 'Sam',
    lastName: 'Lee',
    email: 'sam@example.com',
    passwordHash: 'test-password',
  };
  const create = vi.fn(
    async (data: import('../../domain/entities/user.entity.js').NewUser) =>
      data,
  );
  const crypto = new AuthCryptoService(
    new ConfigService({ JWT_SECRET_KEY: 'test' }),
  );
  const sendVerificationEmail = vi.fn();
  const signup = new SignupUseCase(
    {
      create,
      existsById: vi.fn(),
      replaceVerificationCode: vi.fn(),
      verifyEmail: vi.fn(),
      findForLogin: vi.fn(),
      findForVerification: vi.fn(),
      setVerificationAttempts: vi.fn(),
    },
    crypto,
    { sendVerificationEmail },
  );
  const result = await signup.execute(input);
  expect(result).toEqual({ message: expect.any(String) });
  expect(sendVerificationEmail).toHaveBeenCalledExactlyOnceWith(
    input.email,
    expect.any(String),
  );
  expect(create).toHaveBeenCalledBefore(sendVerificationEmail);
  const [saved] = create.mock.calls[0];
  expect(saved.passwordHash).not.toBe(input.passwordHash);
  expect(
    await crypto.matchesPassword(input.passwordHash, saved.passwordHash),
  ).toBe(true);
  expect(
    await crypto.matchesVerificationCode(
      input.email,
      sendVerificationEmail.mock.calls[0][1],
      saved.verificationCode,
    ),
  ).toBe(true);
});
