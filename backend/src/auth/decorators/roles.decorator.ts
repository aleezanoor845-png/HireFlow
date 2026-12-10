import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../common/roles';

export const ROLES_METADATA_KEY = 'required_roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_METADATA_KEY, roles);
