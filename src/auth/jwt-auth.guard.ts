import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { verify } from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from './public.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic =
      this.reflector.getAllAndOverride<boolean>(
        IS_PUBLIC_KEY,
        [context.getHandler(), context.getClass()],
      );

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization;

    if (typeof authorization !== 'string') {
      throw new UnauthorizedException('Token não informado.');
    }

    const [type, token, extra] = authorization.split(' ');

    if (type !== 'Bearer' || !token || extra !== undefined) {
      throw new UnauthorizedException('Token inválido.');
    }

    const secret = this.configService.get<string>('JWT_SECRET');

    if (!secret) {
      throw new UnauthorizedException('Autenticação indisponível.');
    }

    try {
      const payload = verify(token, secret, {
        algorithms: ['HS256'],
      });

      if (typeof payload !== 'object' || payload === null) {
        throw new Error('Payload inválido.');
      }

      if (
        typeof payload.exp !== 'number' ||
        !Number.isFinite(payload.exp)
      ) {
        throw new Error('Expiração inválida.');
      }

      const usuarioPerfil =
        payload.usuarioPerfil !== undefined
          ? payload.usuarioPerfil
          : payload.role;

      if (
        usuarioPerfil !== 'SINDICO' &&
        usuarioPerfil !== 'MORADOR'
      ) {
        throw new Error('Perfil inválido.');
      }

      if (
        payload.role !== undefined &&
        payload.role !== usuarioPerfil
      ) {
        throw new Error('Perfis conflitantes.');
      }

      if (usuarioPerfil === 'MORADOR') {
        if (
          !Array.isArray(payload.imovelIds) ||
          !payload.imovelIds.every(
            (id: unknown) =>
              typeof id === 'number' &&
              Number.isInteger(id) &&
              id > 0 &&
              id <= 4294967295,
          )
        ) {
          throw new Error('Imóveis inválidos.');
        }
      }

      request.user = {
        ...payload,
        usuarioPerfil,
        role: usuarioPerfil,
      };

      return true;
    } catch {
      throw new UnauthorizedException(
        'Token inválido ou expirado.',
      );
    }
  }
}