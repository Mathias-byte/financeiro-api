import { Role } from './roles.decorator';

export interface JwtPayload {
  role: Role;
  imovelIds?: number[];
  sub?: string | number;
  iat?: number;
  exp?: number;
}