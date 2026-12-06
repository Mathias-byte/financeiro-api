
import 'reflect-metadata';
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  vi,
} from 'vitest';
import {
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { sign } from 'jsonwebtoken';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { PrismaFilter } from '../src/common/prisma.filter';

describe('Financeiro API (E2E)', () => {
  let app: INestApplication;

  const secret = 'segredo-exclusivo-testes-e2e';
  const prefixo = '/condominio/financeiro';

  const prisma = {
    $queryRaw: vi.fn(),
    $queryRawUnsafe: vi.fn(),
    $runCommandRaw: vi.fn(),
    cobranca: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    boleto: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
    },
    pagamento: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
    },
    receita: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    despesa: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };

  function gerarToken(
    role: 'SINDICO' | 'MORADOR',
    imovelIds: number[] = [],
  ) {
    return sign(
      { role, imovelIds },
      secret,
      {
        algorithm: 'HS256',
        expiresIn: '5m',
      },
    );
  }

  beforeAll(async () => {
    const moduleFixture =
      await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .overrideProvider(ConfigService)
        .useValue({
          get: (key: string) =>
            key === 'JWT_SECRET'
              ? secret
              : undefined,
        })
        .compile();

    app = moduleFixture.createNestApplication();

    app.setGlobalPrefix(
      'condominio/financeiro',
      {
        exclude: ['health'],
      },
    );

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    app.useGlobalFilters(new PrismaFilter());

    await app.init();
  });

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.$queryRaw.mockResolvedValue([
      { result: 1 },
    ]);

    prisma.$queryRawUnsafe.mockResolvedValue([
      { result: 1 },
    ]);

    prisma.$runCommandRaw.mockRejectedValue(
      new Error('Use the mongodb provider'),
    );

    const entidades = [
      prisma.cobranca,
      prisma.boleto,
      prisma.pagamento,
      prisma.receita,
      prisma.despesa,
    ];

    for (const entidade of entidades) {
      entidade.findMany.mockResolvedValue([]);
      entidade.count.mockResolvedValue(0);
    }

    prisma.cobranca.findFirst
      .mockResolvedValue(null);

    prisma.boleto.findFirst
      .mockResolvedValue(null);

    prisma.pagamento.findFirst
      .mockResolvedValue(null);

    prisma.cobranca.update.mockResolvedValue({
      id: 1,
      status: 0,
    });
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('Autenticação obrigatória', () => {
    it('deve permitir acesso ao health sem token', async () => {
      await request(app.getHttpServer())
        .get('/health')
        .expect(200);
    });

    it.each([
      'cobrancas',
      'boletos',
      'pagamentos',
      'receitas',
      'despesas',
    ])('deve bloquear %s sem token', async (rota) => {
      await request(app.getHttpServer())
        .get(`${prefixo}/${rota}`)
        .expect(401);
    });

    it('deve rejeitar token inválido', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas`)
        .set('Authorization', 'Bearer invalido')
        .expect(401);
    });

    it('deve rejeitar token expirado', async () => {
      const token = sign(
        { role: 'SINDICO' },
        secret,
        { expiresIn: -1 },
      );

      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas`)
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });
  });

  describe('Permissões do síndico', () => {
    it.each([
      'cobrancas',
      'boletos',
      'pagamentos',
      'receitas',
      'despesas',
    ])('deve permitir acesso a %s', async (rota) => {
      await request(app.getHttpServer())
        .get(`${prefixo}/${rota}`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .expect(200);
    });
  });

  describe('Permissões do morador', () => {
    it.each([
      'cobrancas',
      'boletos',
      'pagamentos',
    ])('deve permitir consultar %s', async (rota) => {
      await request(app.getHttpServer())
        .get(`${prefixo}/${rota}`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [1])}`,
        )
        .expect(200);
    });

    it.each([
      'receitas',
      'despesas',
    ])('deve bloquear acesso a %s', async (rota) => {
      await request(app.getHttpServer())
        .get(`${prefixo}/${rota}`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [1])}`,
        )
        .expect(403);
    });

    it.each([
      'cobrancas',
      'boletos',
      'pagamentos',
      'receitas',
      'despesas',
    ])('deve bloquear escrita em %s', async (rota) => {
      const token = gerarToken('MORADOR', [1]);

      await request(app.getHttpServer())
        .post(`${prefixo}/${rota}`)
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(403);

      await request(app.getHttpServer())
        .patch(`${prefixo}/${rota}/1`)
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(403);

      await request(app.getHttpServer())
        .delete(`${prefixo}/${rota}/1`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });
  });

  describe('Escopo do morador', () => {
    it('deve usar os imóveis do token nas cobranças', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas?imovelId=999`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [1, 2])}`,
        )
        .expect(200);

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              imovelId: { in: [1, 2] },
            }),
          }),
        );
    });

    it('deve usar os imóveis do token nos boletos', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/boletos?imovelId=999`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [1])}`,
        )
        .expect(200);

      expect(prisma.boleto.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobranca: {
                imovelId: { in: [1] },
              },
            }),
          }),
        );
    });

    it('deve usar os imóveis do token nos pagamentos', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/pagamentos?imovelId=999`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [1])}`,
        )
        .expect(200);

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobranca: {
                imovelId: { in: [1] },
              },
            }),
          }),
        );
    });

    it('deve restringir morador sem imóveis', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [])}`,
        )
        .expect(200);

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              imovelId: { in: [] },
            }),
          }),
        );
    });

    it.each([
      'cobrancas',
      'boletos',
      'pagamentos',
    ])('deve retornar 404 em %s sem acesso ao registro', async (rota) => {
      await request(app.getHttpServer())
        .get(`${prefixo}/${rota}/999`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [1])}`,
        )
        .expect(404);
    });
  });

  describe('Exclusão lógica', () => {
    it('deve responder 204 e alterar status para zero', async () => {
      await request(app.getHttpServer())
        .delete(`${prefixo}/cobrancas/1`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .expect(204);

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 1 },
          data: { status: 0 },
        });

      expect(prisma.cobranca.delete)
        .not.toHaveBeenCalled();
    });
  });

  describe('Filtros e validação', () => {
    it('deve aceitar filtros de cobranças', async () => {
      await request(app.getHttpServer())
        .get(
          `${prefixo}/cobrancas?page=1&limit=20&imovelId=1&status=1&busca=Taxa`,
        )
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .expect(200);

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: 1,
              imovelId: 1,
              descricao: {
                contains: 'Taxa',
              },
            }),
          }),
        );
    });

    it('deve aceitar filtro de categoria nas receitas', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/receitas?categoria=Outros`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .expect(200);

      expect(prisma.receita.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              categoria: 'Outros',
            }),
          }),
        );
    });

    it('deve rejeitar parâmetro desconhecido', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas?invalido=1`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .expect(400);
    });

    it('deve rejeitar imóvel inválido', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas?imovelId=-1`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .expect(400);
    });
  });
});
