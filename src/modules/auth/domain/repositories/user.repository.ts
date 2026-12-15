import { User } from '../../presentation/interface/auth.interface.js';
import type {
  NewUser,
  LoginUser,
  VerificationUser,
} from '../entities/user.entity.js';

// repo defines the functions of the data layer. more like what the db
//  expects
// Defines available data operations
// Repository — defines available operations
export abstract class UserRepository {
  abstract create(data: NewUser): Promise<Pick<User, 'firstName' | 'lastName'>>;
  //This simply says: I need a function that accepts an email and returns a user or null.
  abstract findForLogin(email: string): Promise<LoginUser | null>;
  abstract findForVerification(email: string): Promise<VerificationUser | null>;
  abstract setVerificationAttempts(
    email: string,
    attempts: number,
  ): Promise<void>;
}
