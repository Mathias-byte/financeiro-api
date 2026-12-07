import 'reflect-metadata';
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { CobrancaService } from './cobranca.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('CobrancaService', () => {
  let service: CobrancaService;

  const prisma = {
  $transaction: vi.fn(),
    cobranca: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    boleto: {
      updateMany: vi.fn(),
    },
    pagamento: {
      updateMany: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.$transaction.mockImplementation(
    async callback => callback(prisma),
);

    prisma.cobranca.findMany.mockResolvedValue([]);
    prisma.cobranca.count.mockResolvedValue(0);
    prisma.cobranca.updateMany.mockResolvedValue({
      count: 0,
    });

    service = new CobrancaService(
      prisma as unknown as PrismaService,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Escopo do morador', () => {
    it('deve consultar somente os imóveis autorizados', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        undefined,
        undefined,
        [1, 2],
      );

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              imovelId: { in: [1, 2] },
            }),
          }),
        );

      expect(prisma.cobranca.count)
        .toHaveBeenCalledWith({
          where: expect.objectContaining({
            imovelId: { in: [1, 2] },
          }),
        });
    });

    it('deve priorizar os imóveis do JWT sobre o filtro do cliente', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        999,
        undefined,
        [1],
      );

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              imovelId: { in: [1] },
            }),
          }),
        );
    });

    it('deve restringir a consulta quando o morador não possui imóveis', async () => {
      const resultado = await service.findAll(
        1,
        20,
        undefined,
        undefined,
        undefined,
        undefined,
        [],
      );

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              imovelId: { in: [] },
            }),
          }),
        );

      expect(resultado).toEqual({
        data: [],
        total: 0,
      });
    });

    it('deve consultar cobrança por ID dentro do escopo autorizado', async () => {
      const cobranca = {
        id: 10,
        imovelId: 1,
        boleto: null,
      };

      prisma.cobranca.findFirst
        .mockResolvedValue(cobranca);

      const resultado = await service.findOne(
        10,
        [1],
      );

      expect(prisma.cobranca.findFirst)
        .toHaveBeenCalledWith({
          where: {
            id: 10,
            imovelId: { in: [1] },
          },
          include: {
            boleto: true,
          },
        });

      expect(resultado).toEqual(cobranca);
    });

    it('deve retornar erro quando a cobrança não pertence ao escopo', async () => {
      prisma.cobranca.findFirst
        .mockResolvedValue(null);

      await expect(
        service.findOne(10, [999]),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.cobranca.findFirst)
        .toHaveBeenCalledWith({
          where: {
            id: 10,
            imovelId: { in: [999] },
          },
          include: {
            boleto: true,
          },
        });
    });
  });

  describe('Exclusão lógica', () => {
    it('deve alterar o status para zero sem excluir fisicamente', async () => {
      prisma.cobranca.update.mockResolvedValue({
        id: 10,
        status: 0,
      });

      const resultado = await service.remove(10);

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 10 },
          data: { status: 0 },
        });

      expect(prisma.cobranca.delete)
        .not.toHaveBeenCalled();

      expect(resultado).toEqual({
        id: 10,
        status: 0,
      });
    });

    it('deve excluir também o boleto e os pagamentos da cobrança', async () => {
      prisma.cobranca.update.mockResolvedValue({
        id: 10,
        status: 0,
      });

      await service.remove(10);

      expect(prisma.boleto.updateMany)
        .toHaveBeenCalledWith({
          where: { cobrancaId: 10 },
          data: { status: 0 },
        });

      expect(prisma.pagamento.updateMany)
        .toHaveBeenCalledWith({
          where: { cobrancaId: 10 },
          data: { status: 0 },
        });
    });
  });

  describe('Criação com exclusão lógica', () => {
    const dto = {
      imovelId: 1,
      descricao: 'Taxa de dezembro',
      competencia: '2026-12-01',
      vencimento: '2026-12-10',
      valor: 850,
    };

    beforeEach(() => {
      prisma.cobranca.findUniqueOrThrow
        .mockResolvedValue({ id: 7 });
    });

    it('deve criar a cobrança quando não existe registro para o imóvel e a competência', async () => {
      prisma.cobranca.findFirst.mockResolvedValue(null);
      prisma.cobranca.create.mockResolvedValue({ id: 7 });

      await service.create(dto);

      expect(prisma.cobranca.findFirst)
        .toHaveBeenCalledWith({
          where: {
            imovelId: 1,
            competencia: new Date('2026-12-01'),
          },
        });

      expect(prisma.cobranca.create)
        .toHaveBeenCalledTimes(1);

      expect(prisma.cobranca.update)
        .not.toHaveBeenCalled();
    });

    it('deve recusar com 409 quando já existe cobrança ativa para o imóvel e a competência', async () => {
      prisma.cobranca.findFirst.mockResolvedValue({
        id: 7,
        status: 1,
      });

      await expect(service.create(dto))
        .rejects
        .toBeInstanceOf(ConflictException);

      expect(prisma.cobranca.create)
        .not.toHaveBeenCalled();

      expect(prisma.cobranca.update)
        .not.toHaveBeenCalled();
    });

    it('deve reativar a cobrança excluída com os novos dados e sem o boleto e os pagamentos antigos', async () => {
      prisma.cobranca.findFirst.mockResolvedValue({
        id: 7,
        status: 0,
      });
      prisma.cobranca.update.mockResolvedValue({ id: 7 });

      await service.create(dto);

      expect(prisma.cobranca.create)
        .not.toHaveBeenCalled();

      expect(prisma.boleto.updateMany)
        .toHaveBeenCalledWith({
          where: { cobrancaId: 7 },
          data: { status: 0 },
        });

      expect(prisma.pagamento.updateMany)
        .toHaveBeenCalledWith({
          where: { cobrancaId: 7 },
          data: { status: 0 },
        });

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 7 },
          data: {
            descricao: 'Taxa de dezembro',
            competencia: new Date('2026-12-01'),
            valor: 850,
            vencimento: new Date('2026-12-10'),
            situacao: 'PENDENTE',
            status: 1,
          },
        });
    });
  });

  describe('Filtros e paginação', () => {
    it('deve filtrar pelo status', async () => {
      await service.findAll(1, 20, 1);

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: 1,
            }),
          }),
        );
    });

    it('deve filtrar pela situação da cobrança', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        'PENDENTE',
      );

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              situacao: 'PENDENTE',
            }),
          }),
        );
    });

    it('deve aceitar filtro por imóvel sem escopo de morador', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        5,
      );

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              imovelId: 5,
            }),
          }),
        );
    });

    it('deve buscar pela descrição da cobrança', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        undefined,
        'Taxa condominial',
      );

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              descricao: {
                contains: 'Taxa condominial',
              },
            }),
          }),
        );
    });

    it('deve aplicar a paginação corretamente', async () => {
      await service.findAll(2, 20);

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            skip: 20,
            take: 20,
            orderBy: { id: 'desc' },
          }),
        );
    });

    it('deve incluir o boleto relacionado', async () => {
      await service.findAll(1, 20);

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            include: {
              boleto: true,
            },
          }),
        );
    });
  });

  describe('Atualização automática de vencimentos', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(
        new Date('2026-12-06T15:00:00.000Z'),
      );
    });

    const hoje = new Date(
      '2026-12-06T00:00:00.000Z',
    );

    it('deve atualizar cobranças pendentes com vencimento anterior ao dia atual', async () => {
      await service.findAll(1, 20);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenNthCalledWith(1, {
          where: {
            AND: [
              { imovelId: undefined },
              {
                status: 1,
                situacao: 'PENDENTE',
                vencimento: {
                  lt: hoje,
                },
              },
            ],
          },
          data: {
            situacao: 'VENCIDO',
          },
        });
    });

    it('deve solicitar atualização apenas de cobranças ativas e pendentes para VENCIDO', async () => {
      await service.findAll(1, 20);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenNthCalledWith(1,
          expect.objectContaining({
            where: {
              AND: [
                expect.any(Object),
                {
                  status: 1,
                  situacao: 'PENDENTE',
                  vencimento: {
                    lt: hoje,
                  },
                },
              ],
            },
          }),
        );
    });

    it('deve retornar cobranças prorrogadas para PENDENTE', async () => {
      await service.findAll(1, 20);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenNthCalledWith(2, {
          where: {
            AND: [
              { imovelId: undefined },
              {
                status: 1,
                situacao: 'VENCIDO',
                vencimento: {
                  gte: hoje,
                },
              },
            ],
          },
          data: {
            situacao: 'PENDENTE',
          },
        });
    });

    it('deve restringir a atualização aos imóveis autorizados', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        999,
        undefined,
        [1, 2],
      );

      for (const [argumento] of
        prisma.cobranca.updateMany.mock.calls) {
        expect(argumento.where.AND[0]).toEqual({
          imovelId: { in: [1, 2] },
        });
      }

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);
    });

    it('deve preservar o escopo vazio do morador durante a atualização', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        undefined,
        undefined,
        [],
      );

      for (const [argumento] of
        prisma.cobranca.updateMany.mock.calls) {
        expect(argumento.where.AND[0]).toEqual({
          imovelId: { in: [] },
        });
      }

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);
    });

    it('deve atualizar a cobrança individual dentro do escopo autorizado', async () => {
      prisma.cobranca.findFirst.mockResolvedValue({
        id: 10,
        imovelId: 1,
        situacao: 'VENCIDO',
      });

      await service.findOne(10, [1]);

      for (const [argumento] of
        prisma.cobranca.updateMany.mock.calls) {
        expect(argumento.where.AND[0]).toEqual({
          id: 10,
          imovelId: { in: [1] },
        });
      }

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);
    });

    it('deve atualizar os vencimentos antes de listar e contar cobranças vencidas', async () => {
      await service.findAll(
        1,
        20,
        1,
        'VENCIDO',
      );

      const ordemAtualizacao =
        prisma.cobranca.updateMany.mock
          .invocationCallOrder[1];

      const ordemListagem =
        prisma.cobranca.findMany.mock
          .invocationCallOrder[0];

      const ordemContagem =
        prisma.cobranca.count.mock
          .invocationCallOrder[0];

      expect(ordemAtualizacao)
        .toBeLessThan(ordemListagem);

      expect(ordemAtualizacao)
        .toBeLessThan(ordemContagem);

      expect(prisma.cobranca.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              situacao: 'VENCIDO',
              status: 1,
            }),
          }),
        );

      expect(prisma.cobranca.count)
        .toHaveBeenCalledWith({
          where: expect.objectContaining({
            situacao: 'VENCIDO',
            status: 1,
          }),
        });
    });
  });
    describe('Atualização imediata de vencimentos', () => {
    it('deve retornar cobrança vencida imediatamente após criar', async () => {
      const dto = {
        imovelId: 1,
        competencia: '2020-01-01',
        vencimento: '2020-01-10',
        valor: 500,
        status: 1,
      };

      prisma.cobranca.create.mockResolvedValue({
        id: 10,
      });

      prisma.cobranca.findUniqueOrThrow.mockResolvedValue({
        id: 10,
        situacao: 'VENCIDO',
      });

      const resultado = await service.create(dto);

      expect(prisma.$transaction)
        .toHaveBeenCalledTimes(1);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);

      expect(resultado.situacao).toBe('VENCIDO');
    });

    it('deve retornar cobrança prorrogada imediatamente após atualizar', async () => {
      prisma.cobranca.update.mockResolvedValue({
        id: 10,
      });

      prisma.cobranca.findUniqueOrThrow.mockResolvedValue({
        id: 10,
        situacao: 'PENDENTE',
      });

      const resultado = await service.update(10, {
        vencimento: '2099-01-10',
      });

      expect(prisma.$transaction)
        .toHaveBeenCalledTimes(1);

      expect(prisma.cobranca.updateMany)
        .toHaveBeenCalledTimes(2);

      expect(resultado.situacao).toBe('PENDENTE');
    });
  });
});