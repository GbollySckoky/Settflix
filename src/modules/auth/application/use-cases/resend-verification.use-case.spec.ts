import { Test } from '@nestjs/testing';
import { expect, it, vi, onTestFinished } from 'vitest';
import { UserRepository } from '../../domain/repositories/user.repository.js';
import { AuthCrypto } from '../ports/auth-crypto.js';
import { MailPort } from '../ports/mail.port.js';
import { ResendVerificationUseCase } from './resend-verification.use-case.js';

it.each([true, false])(
  'only sends a replacement code after saving it (saved: %s)',
  async (saved) => {
    const replaceVerificationCode = vi.fn().mockResolvedValue(saved);
    const sendVerificationEmail = vi.fn();
    const module = await Test.createTestingModule({
      providers: [
        ResendVerificationUseCase,
        {
          provide: UserRepository,
          useValue: {
            findForLogin: async () => ({ id: 'user', passwordHash: 'hash' }),
            replaceVerificationCode,
          },
        },
        {
          provide: AuthCrypto,
          useValue: {
            matchesPassword: async () => true,
            generateVerificationCode: () => '012345',
            hashVerificationCode: () => 'digest',
          },
        },
        { provide: MailPort, useValue: { sendVerificationEmail } },
      ],
    }).compile();
    onTestFinished(() => module.close());
    const result = module
      .get(ResendVerificationUseCase)
      .execute({ email: 'Sam@example.com', passwordHash: 'password' });
    if (!saved) {
      await expect(result).rejects.toThrow(
        'Account already verified or code recently issued',
      );
      expect(sendVerificationEmail).not.toHaveBeenCalled();
      return;
    }
    await expect(result).resolves.toEqual({
      message: 'Verification code sent',
    });
    expect(replaceVerificationCode).toHaveBeenCalledBefore(
      sendVerificationEmail,
    );
    expect(sendVerificationEmail).toHaveBeenCalledExactlyOnceWith(
      'sam@example.com',
      '012345',
    );
  },
);
