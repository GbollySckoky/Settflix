import { User } from '../../presentation/interface/auth.interface.js';

// entity defines the business rules. more like what the be expects
// Entity — defines business rules
// Omit is a built-in TypeScript utility type that removes specified properties from another type.
export type NewUser = Omit<User, 'id'>;
// Pick selects only the properties you need.
export type LoginUser = Pick<User, 'id' | 'email' | 'passwordHash'> & {
  emailVerified: boolean;
  isSuspended: boolean;
};
export type VerificationUser = Omit<
  User,
  'firstName' | 'lastName' | 'passwordHash'
>;
