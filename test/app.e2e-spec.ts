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
import { Prisma } from '@prisma/client';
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
    $transaction: vi.fn(),
    cobranca: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    boleto: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    pagamento: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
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
    usuarioPerfil: 'SINDICO' | 'MORADOR',
    imovelIds: number[] = [],
  ) {
    return sign(
      {
        usuarioPerfil,
        usuarioId: usuarioPerfil === 'SINDICO' ? 10 : 20,
        moradorId: usuarioPerfil === 'MORADOR' ? 30 : null,
        imovelIds,
      },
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

    prisma.$transaction.mockImplementation(
      async (callback) => callback(prisma),
    );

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

    prisma.cobranca.findFirst.mockResolvedValue(null);
    prisma.boleto.findFirst.mockResolvedValue(null);
    prisma.pagamento.findFirst.mockResolvedValue(null);

    prisma.cobranca.findUnique.mockResolvedValue({
      id: 1,
      imovelId: 1,
      valor: new Prisma.Decimal(500),
      situacao: 'PENDENTE',
      vencimento: new Date('2099-12-31'),
      status: 1,
    });

    prisma.pagamento.findUnique.mockResolvedValue({
      id: 10,
      cobrancaId: 1,
      valorPago: new Prisma.Decimal(100),
      status: 1,
    });

    prisma.cobranca.update.mockResolvedValue({
      id: 1,
      status: 0,
    });

    prisma.cobranca.updateMany.mockResolvedValue({
      count: 0,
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
        {
          usuarioPerfil: 'SINDICO',
          usuarioId: 10,
          moradorId: null,
          imovelIds: [],
        },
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

  describe('Atualização automática de vencimentos', () => {
    it('deve atualizar cobranças antes de realizar a listagem', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .expect(200);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenNthCalledWith(1, {
          where: {
            AND: [
              { imovelId: undefined },
              {
                status: 1,
                situacao: 'PENDENTE',
                vencimento: {
                  lt: expect.any(Date),
                },
              },
            ],
          },
          data: {
            situacao: 'VENCIDO',
          },
        });

      expect(
        prisma.cobranca.updateMany.mock
          .invocationCallOrder[1],
      ).toBeLessThan(
        prisma.cobranca.findMany.mock
          .invocationCallOrder[0],
      );

      expect(
        prisma.cobranca.updateMany.mock
          .invocationCallOrder[1],
      ).toBeLessThan(
        prisma.cobranca.count.mock
          .invocationCallOrder[0],
      );
    });

    it('deve aceitar filtro de cobranças vencidas', async () => {
      const cobranca = {
        id: 10,
        imovelId: 1,
        status: 1,
        situacao: 'VENCIDO',
        boleto: null,
      };

      prisma.cobranca.findMany.mockResolvedValue([
        cobranca,
      ]);

      prisma.cobranca.count.mockResolvedValue(1);

      const resposta = await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas?status=1&situacao=VENCIDO`)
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
              situacao: 'VENCIDO',
            }),
          }),
        );

      expect(resposta.body).toEqual({
        data: [cobranca],
        total: 1,
      });
    });

    it('deve solicitar retorno de cobranças prorrogadas para PENDENTE', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .expect(200);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenNthCalledWith(2, {
          where: {
            AND: [
              { imovelId: undefined },
              {
                status: 1,
                situacao: 'VENCIDO',
                vencimento: {
                  gte: expect.any(Date),
                },
              },
            ],
          },
          data: {
            situacao: 'PENDENTE',
          },
        });
    });

    it('deve atualizar somente os imóveis autorizados do morador', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas?imovelId=999`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [1, 2])}`,
        )
        .expect(200);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);

      for (const [argumento] of
        prisma.cobranca.updateMany.mock.calls) {
        expect(argumento.where.AND[0]).toEqual({
          imovelId: { in: [1, 2] },
        });
      }
    });

    it('deve restringir atualização para morador sem imóveis', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [])}`,
        )
        .expect(200);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);

      for (const [argumento] of
        prisma.cobranca.updateMany.mock.calls) {
        expect(argumento.where.AND[0]).toEqual({
          imovelId: { in: [] },
        });
      }
    });

    it('deve atualizar cobrança individual dentro do escopo autorizado', async () => {
      const cobranca = {
        id: 10,
        imovelId: 1,
        status: 1,
        situacao: 'VENCIDO',
        boleto: null,
      };

      prisma.cobranca.findFirst
        .mockResolvedValue(cobranca);

      const resposta = await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas/10`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('MORADOR', [1])}`,
        )
        .expect(200);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);

      for (const [argumento] of
        prisma.cobranca.updateMany.mock.calls) {
        expect(argumento.where.AND[0]).toEqual({
          id: 10,
          imovelId: { in: [1] },
        });
      }

      expect(resposta.body).toEqual(cobranca);
    });

    it('não deve atualizar cobranças em requisição sem autenticação', async () => {
      await request(app.getHttpServer())
        .get(`${prefixo}/cobrancas`)
        .expect(401);

      expect(prisma.cobranca.updateMany)
        .not.toHaveBeenCalled();
    });
  });

  describe('Validação de pagamentos', () => {
    const dadosPagamento = {
      cobrancaId: 1,
      valorPago: 100,
      dataPagamento: '2026-12-01T10:00:00Z',
      formaPagamento: 'PIX',
      status: 1,
    };

    it('deve rejeitar pagamento em cobrança cancelada', async () => {
      prisma.cobranca.findUnique.mockResolvedValue({
        id: 1,
        valor: new Prisma.Decimal(500),
        situacao: 'CANCELADO',
        vencimento: new Date('2099-12-31'),
        status: 1,
      });

      await request(app.getHttpServer())
        .post(`${prefixo}/pagamentos`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send(dadosPagamento)
        .expect(400);

      expect(prisma.pagamento.create)
        .not.toHaveBeenCalled();
    });

    it('deve rejeitar pagamento em cobrança inexistente', async () => {
      prisma.cobranca.findUnique.mockResolvedValue(null);

      await request(app.getHttpServer())
        .post(`${prefixo}/pagamentos`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send(dadosPagamento)
        .expect(400);

      expect(prisma.pagamento.create)
        .not.toHaveBeenCalled();
    });

    it('deve rejeitar pagamento acima do valor devido', async () => {
      await request(app.getHttpServer())
        .post(`${prefixo}/pagamentos`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send({
          ...dadosPagamento,
          valorPago: 501,
        })
        .expect(400);

      expect(prisma.pagamento.create)
        .not.toHaveBeenCalled();
    });

    it('deve rejeitar pagamentos acumulados acima do devido', async () => {
      prisma.pagamento.findMany.mockResolvedValue([
        {
          valorPago: new Prisma.Decimal(450),
        },
      ]);

      await request(app.getHttpServer())
        .post(`${prefixo}/pagamentos`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send(dadosPagamento)
        .expect(400);

      expect(prisma.pagamento.create)
        .not.toHaveBeenCalled();
    });

    it('deve rejeitar alteração acima do saldo disponível', async () => {
      prisma.pagamento.findMany.mockResolvedValue([
        {
          valorPago: new Prisma.Decimal(400),
        },
      ]);

      await request(app.getHttpServer())
        .patch(`${prefixo}/pagamentos/10`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send({
          valorPago: 101,
        })
        .expect(400);

      expect(prisma.pagamento.update)
        .not.toHaveBeenCalled();
    });

    it('deve rejeitar transferência para cobrança cancelada', async () => {
      prisma.cobranca.findUnique.mockResolvedValue({
        id: 2,
        valor: new Prisma.Decimal(500),
        situacao: 'CANCELADO',
        vencimento: new Date('2099-12-31'),
        status: 1,
      });

      await request(app.getHttpServer())
        .patch(`${prefixo}/pagamentos/10`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send({
          cobrancaId: 2,
        })
        .expect(400);

      expect(prisma.pagamento.update)
        .not.toHaveBeenCalled();
    });

    it('deve permitir pagamento exatamente igual ao saldo', async () => {
      prisma.pagamento.findMany
        .mockResolvedValueOnce([
          {
            valorPago: new Prisma.Decimal(400),
          },
        ])
        .mockResolvedValueOnce([
          {
            valorPago: new Prisma.Decimal(400),
          },
          {
            valorPago: new Prisma.Decimal(100),
          },
        ]);

      prisma.pagamento.create.mockResolvedValue({
        id: 10,
        cobrancaId: 1,
        valorPago: new Prisma.Decimal(100),
        status: 1,
      });

      await request(app.getHttpServer())
        .post(`${prefixo}/pagamentos`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send(dadosPagamento)
        .expect(201);

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 1 },
          data: { situacao: 'PAGO' },
        });
    });
  });

  describe('Validação de boletos', () => {
    it('deve retornar 409 ao cadastrar boleto duplicado', async () => {
      const erro = new Prisma.PrismaClientKnownRequestError(
        'Registro duplicado',
        {
          code: 'P2002',
          clientVersion: '6.19.0',
          meta: {
            target: ['cobrancaId'],
          },
        },
      );

      prisma.boleto.create.mockRejectedValue(erro);

      const resposta = await request(app.getHttpServer())
        .post(`${prefixo}/boletos`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send({
          cobrancaId: 1,
        })
        .expect(409);

      expect(resposta.body.statusCode).toBe(409);

      expect(prisma.boleto.create)
        .toHaveBeenCalledTimes(1);
    });

    it('deve criar boleto ativo por padrão', async () => {
      prisma.boleto.create.mockResolvedValue({
        id: 10,
        cobrancaId: 1,
        status: 1,
      });

      const resposta = await request(app.getHttpServer())
        .post(`${prefixo}/boletos`)
        .set(
          'Authorization',
          `Bearer ${gerarToken('SINDICO')}`,
        )
        .send({
          cobrancaId: 1,
        })
        .expect(201);

      expect(prisma.boleto.create)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              cobrancaId: 1,
              status: 1,
            }),
          }),
        );

      expect(resposta.body.status).toBe(1);
    });
  });

  describe('Status ativo por padrão', () => {
    const rotas = [
      ['cobrancas', prisma.cobranca],
      ['boletos', prisma.boleto],
      ['pagamentos', prisma.pagamento],
      ['receitas', prisma.receita],
      ['despesas', prisma.despesa],
    ] as const;

    it.each(rotas)(
      'deve listar somente registros ativos em %s',
      async (rota, entidade) => {
        await request(app.getHttpServer())
          .get(`${prefixo}/${rota}`)
          .set(
            'Authorization',
            `Bearer ${gerarToken('SINDICO')}`,
          )
          .expect(200);

        expect(entidade.findMany)
          .toHaveBeenCalledWith(
            expect.objectContaining({
              where: expect.objectContaining({
                status: 1,
              }),
            }),
          );

        expect(entidade.count)
          .toHaveBeenCalledWith({
            where: expect.objectContaining({
              status: 1,
            }),
          });
      },
    );

    it.each(rotas)(
      'deve aceitar filtro de inativos em %s',
      async (rota, entidade) => {
        await request(app.getHttpServer())
          .get(`${prefixo}/${rota}?status=0`)
          .set(
            'Authorization',
            `Bearer ${gerarToken('SINDICO')}`,
          )
          .expect(200);

        expect(entidade.findMany)
          .toHaveBeenCalledWith(
            expect.objectContaining({
              where: expect.objectContaining({
                status: 0,
              }),
            }),
          );

        expect(entidade.count)
          .toHaveBeenCalledWith({
            where: expect.objectContaining({
              status: 0,
            }),
          });
      },
    );
  });
});