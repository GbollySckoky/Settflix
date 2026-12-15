export interface AuthUser {
  id: string;
  email: string;
  role: 'user';
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  verificationCode: string;
  verificationCodeExpiresAt: Date;
  verificationAttempts: number;
}