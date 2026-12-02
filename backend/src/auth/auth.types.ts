import type { UserRole } from '../common/roles';
import type { Request } from 'express';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  iss?: string;
  aud?: string | string[];
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: string;
  sub: string;
  email: string | null;
  fullName: string | null;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}
