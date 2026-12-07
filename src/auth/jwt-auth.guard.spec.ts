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
      { usuarioPerfil: 'SINDICO' },
      secret,
      { expiresIn: -60 },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar token sem expiração', () => {
    const token = sign(
      { usuarioPerfil: 'SINDICO' },
      secret,
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar assinatura incorreta', () => {
    const token = sign(
      { usuarioPerfil: 'SINDICO' },
      'outra-chave-ficticia',
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar algoritmo diferente de HS256', () => {
    const token = sign(
      { usuarioPerfil: 'SINDICO' },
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
      { usuarioPerfil: 'ADMIN' },
      secret,
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve rejeitar morador sem imovelIds', () => {
    const token = sign(
      {
        usuarioPerfil: 'MORADOR',
        usuarioId: 10,
        moradorId: 20,
      },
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
        usuarioPerfil: 'MORADOR',
        usuarioId: 10,
        moradorId: 20,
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
      {
        usuarioPerfil: 'SINDICO',
        usuarioId: 10,
        moradorId: null,
        imovelIds: [],
      },
      secret,
      { expiresIn: '5m' },
    );

    const { context, request } = criarContexto(
      `Bearer ${token}`,
    );

    expect(guard.canActivate(context)).toBe(true);

    expect(request.user).toMatchObject({
      usuarioPerfil: 'SINDICO',
      role: 'SINDICO',
      usuarioId: 10,
      moradorId: null,
      imovelIds: [],
    });
  });

  it('deve aceitar token válido de morador', () => {
    const token = sign(
      {
        usuarioPerfil: 'MORADOR',
        usuarioId: 10,
        moradorId: 20,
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
      usuarioPerfil: 'MORADOR',
      role: 'MORADOR',
      usuarioId: 10,
      moradorId: 20,
      imovelIds: [1, 2],
    });
  });

  it('deve aceitar token antigo com role', () => {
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
      usuarioPerfil: 'SINDICO',
      role: 'SINDICO',
    });
  });

  it('deve rejeitar perfis conflitantes', () => {
    const token = sign(
      {
        usuarioPerfil: 'MORADOR',
        role: 'SINDICO',
        imovelIds: [1],
      },
      secret,
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve aceitar os dois campos quando são iguais', () => {
    const token = sign(
      {
        usuarioPerfil: 'SINDICO',
        role: 'SINDICO',
      },
      secret,
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('deve rejeitar token sem perfil', () => {
    const token = sign(
      { usuarioId: 10 },
      secret,
      { expiresIn: '5m' },
    );

    const { context } = criarContexto(`Bearer ${token}`);

    expect(() => guard.canActivate(context))
      .toThrow(UnauthorizedException);
  });

  it('deve aceitar morador sem imóveis vinculados', () => {
    const token = sign(
      {
        usuarioPerfil: 'MORADOR',
        usuarioId: 10,
        moradorId: 20,
        imovelIds: [],
      },
      secret,
      { expiresIn: '5m' },
    );

    const { context, request } = criarContexto(
      `Bearer ${token}`,
    );

    expect(guard.canActivate(context)).toBe(true);

    expect(request.user).toMatchObject({
      usuarioPerfil: 'MORADOR',
      role: 'MORADOR',
      imovelIds: [],
    });
  });
});