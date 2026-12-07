import { Role } from './roles.decorator';

export interface JwtPayload {
  usuarioPerfil: Role;
  role: Role;
  usuarioId?: number | string;
  moradorId?: number | string | null;
  imovelIds?: number[];
  sub?: string | number;
  iat?: number;
  exp?: number;
}