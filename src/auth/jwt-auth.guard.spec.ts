
import 'reflect-metadata';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { sign } from 'jsonwebtoken';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const secret = 'chave-ficticia-exclusiva-para-testes';

  let guard: JwtAuthGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();

    vi.spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue(false);

    const configService = new ConfigService({
      JWT_SECRET: secret,
    });

    guard = new JwtAuthGuard(
      reflector,
      configService,
    );
  });

  function criarContexto(authorization?: string) {
    const request = {
      headers: { authorization },
      user: undefined,
    };

    const context = {
      getHandler: () => () => {},
      getClass: () => class {},
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    return { context, request };
  }

  it('deve permitir acesso a uma rota pública', () => {
    vi.spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue(true);

    const { context } = criarContexto();

    expect(guard.canActivate(context)).toBe(true);
  });

  it('deve rejeitar requisição sem token', () => {
    const { context } = criarContexto();

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar token inválido', () => {
    const { context } = criarContexto(
      'Bearer token-invalido',
    );

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar token expirado', () => {
    const token = sign(
      { role: 'SINDICO' },
      secret,
      { expiresIn: -60 },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar token sem expiração', () => {
    const token = sign(
      { role: 'SINDICO' },
      secret,
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar assinatura incorreta', () => {
    const token = sign(
      { role: 'SINDICO' },
      'outra-chave-ficticia',
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar algoritmo diferente de HS256', () => {
    const token = sign(
      { role: 'SINDICO' },
      secret,
      {
        algorithm: 'HS384',
        expiresIn: '5m',
      },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar perfil inválido', () => {
    const token = sign(
      { role: 'ADMIN' },
      secret,
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar morador sem imovelIds', () => {
    const token = sign(
      { role: 'MORADOR' },
      secret,
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar morador com imóveis inválidos', () => {
    const token = sign(
      {
        role: 'MORADOR',
        imovelIds: [-1, 0],
      },
      secret,
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve aceitar token válido de síndico', () => {
    const token = sign(
      { role: 'SINDICO' },
      secret,
      { expiresIn: '5m' },
    );

    const { context, request } = criarContexto(
      `Bearer ${token}`,
    );

    expect(guard.canActivate(context)).toBe(true);

    expect(request.user).toMatchObject({
      role: 'SINDICO',
    });
  });

  it('deve aceitar token válido de morador', () => {
    const token = sign(
      {
        role: 'MORADOR',
        imovelIds: [1, 2],
      },
      secret,
      { expiresIn: '5m' },
    );

    const { context, request } = criarContexto(
      `Bearer ${token}`,
    );

    expect(guard.canActivate(context)).toBe(true);

    expect(request.user).toMatchObject({
      role: 'MORADOR',
      imovelIds: [1, 2],
    });
  });
});
