import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role, ROLES_KEY } from './roles.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';
import { JwtPayload } from './jwt-payload.interface';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [
      context.getHandler(),
      context.getClass(),
    ];

    const isPublic =
      this.reflector.getAllAndOverride<boolean>(
        IS_PUBLIC_KEY,
        targets,
      );

    if (isPublic) {
      return true;
    }

    const roles =
      this.reflector.getAllAndOverride<Role[]>(
        ROLES_KEY,
        targets,
      ) ?? ['SINDICO'];

    const request = context.switchToHttp().getRequest();
    const user = request.user as JwtPayload | undefined;

    if (!user || !roles.includes(user.usuarioPerfil)) {
      throw new ForbiddenException('Acesso não permitido.');
    }

    return true;
  }
}