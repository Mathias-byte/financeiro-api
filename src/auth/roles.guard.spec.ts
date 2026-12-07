import 'reflect-metadata';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from './roles.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';
import type { Role } from './roles.decorator';
import type { JwtPayload } from './jwt-payload.interface';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  function criarContexto(
    user?: JwtPayload,
    roles?: Role[],
    isPublic = false,
  ) {
    vi.spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key) => {
        if (key === IS_PUBLIC_KEY) {
          return isPublic;
        }

        if (key === ROLES_KEY) {
          return roles;
        }

        return undefined;
      });

    return {
      getHandler: () => () => {},
      getClass: () => class {},
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  it('deve permitir acesso a uma rota pública', () => {
    const context = criarContexto(
      undefined,
      undefined,
      true,
    );

    expect(guard.canActivate(context)).toBe(true);
  });

  it('deve permitir acesso ao síndico', () => {
    const context = criarContexto(
      {
        usuarioPerfil: 'SINDICO',
        role: 'SINDICO',
        usuarioId: 10,
        moradorId: null,
        imovelIds: [],
      },
      ['SINDICO'],
    );

    expect(guard.canActivate(context)).toBe(true);
  });

  it('deve permitir acesso ao morador autorizado', () => {
    const context = criarContexto(
      {
        usuarioPerfil: 'MORADOR',
        role: 'MORADOR',
        usuarioId: 20,
        moradorId: 30,
        imovelIds: [1],
      },
      ['SINDICO', 'MORADOR'],
    );

    expect(guard.canActivate(context)).toBe(true);
  });

  it('deve bloquear morador em rota exclusiva do síndico', () => {
    const context = criarContexto(
      {
        usuarioPerfil: 'MORADOR',
        role: 'MORADOR',
        usuarioId: 20,
        moradorId: 30,
        imovelIds: [1],
      },
      ['SINDICO'],
    );

    expect(() => guard.canActivate(context))
      .toThrow(ForbiddenException);
  });

  it('deve bloquear usuário não autenticado', () => {
    const context = criarContexto(
      undefined,
      ['SINDICO', 'MORADOR'],
    );

    expect(() => guard.canActivate(context))
      .toThrow(ForbiddenException);
  });

  it('deve permitir síndico quando não há perfil explícito', () => {
    const context = criarContexto({
      usuarioPerfil: 'SINDICO',
      role: 'SINDICO',
      usuarioId: 10,
      moradorId: null,
      imovelIds: [],
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('deve bloquear morador quando não há perfil explícito', () => {
    const context = criarContexto({
      usuarioPerfil: 'MORADOR',
      role: 'MORADOR',
      usuarioId: 20,
      moradorId: 30,
      imovelIds: [1],
    });

    expect(() => guard.canActivate(context))
      .toThrow(ForbiddenException);
  });

  it('deve utilizar usuarioPerfil na verificação de permissões', () => {
    const context = criarContexto(
      {
        usuarioPerfil: 'MORADOR',
        role: 'SINDICO',
        usuarioId: 20,
        moradorId: 30,
        imovelIds: [1],
      },
      ['SINDICO'],
    );

    expect(() => guard.canActivate(context))
      .toThrow(ForbiddenException);
  });
});