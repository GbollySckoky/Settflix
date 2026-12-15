import { ResendVerificationUseCase } from '../../application/use-cases/resend-verification.use-case.js';
import { Test } from '@nestjs/testing';
import { onTestFinished } from 'vitest';
import { SignupUseCase } from '../../application/use-cases/signup.use-case.js';
import { LoginUseCase } from '../../application/use-cases/login.use-case.js';
import { VerifyEmailUseCase } from '../../application/use-cases/verify-email.use-case.js';
import { expect, it, vi } from 'vitest';
import { validate } from 'class-validator';
import { AuthController } from './auth.controller.js';
import { VerifyEmailDto } from '../dto/verify-email.dto.js';

it('delegates requests and keeps the signup code out of the response', async () => {
  const signup = vi
    .fn()
    .mockResolvedValue({ message: 'Registered', verificationCode: '123456' });
  const resend = vi
    .fn()
    .mockResolvedValue({ message: 'Verification code sent' });
  const login = vi.fn().mockResolvedValue({ access_token: 'login' });
  const verify = vi.fn().mockResolvedValue({ access_token: 'verified' });
  const module = await Test.createTestingModule({
    controllers: [AuthController],
    providers: [
      { provide: ResendVerificationUseCase, useValue: { execute: resend } },
      { provide: SignupUseCase, useValue: { execute: signup } },
      { provide: LoginUseCase, useValue: { execute: login } },
      { provide: VerifyEmailUseCase, useValue: { execute: verify } },
    ],
  }).compile();
  const controller = module.get(AuthController);
  onTestFinished(() => module.close());
  const credentials = {
    email: 'sam@example.com',
    passwordHash: 'test-password',
  };
  const input = { ...credentials, firstName: 'Sam', lastName: 'Lee' };
  expect(await controller.signup(input)).toEqual({ message: 'Registered' });
  expect(signup).toHaveBeenCalledWith(input);
  expect(await controller.login(credentials)).toEqual({
    access_token: 'login',
  });
  expect(login).toHaveBeenCalledWith(credentials);
  expect(await controller.resendVerification(credentials)).toEqual({
    message: 'Verification code sent',
  });
  expect(resend).toHaveBeenCalledWith(credentials);
  expect(
    await controller.verifyEmail({ email: credentials.email, code: '123456' }),
  ).toEqual({ access_token: 'verified' });
  expect(verify).toHaveBeenCalledWith(credentials.email, '123456');
});

it('rejects invalid email addresses and malformed codes', async () => {
  const dto = Object.assign(new VerifyEmailDto(), {
    email: 'bad',
    code: '12345x',
  });
  expect(await validate(dto)).toHaveLength(2);
});
