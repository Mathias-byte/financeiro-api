
import 'reflect-metadata';
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { PagamentoService } from './pagamento.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { CreatePagamentoDto } from './pagamento.dto';

describe('PagamentoService', () => {
  let service: PagamentoService;

  const prisma = {
    pagamento: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    cobranca: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  const dto: CreatePagamentoDto = {
    cobrancaId: 1,
    valorPago: 500,
    formaPagamento: 'PIX',
    dataPagamento: '2026-12-01T10:00:00Z',
    status: 1,
  };

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.$transaction.mockImplementation(
      async (callback) => callback(prisma),
    );

    prisma.pagamento.findMany.mockResolvedValue([]);
    prisma.pagamento.count.mockResolvedValue(0);

    prisma.pagamento.create.mockResolvedValue({
      id: 10,
      cobrancaId: 1,
      valorPago: 500,
      status: 1,
    });

    prisma.pagamento.findUnique.mockResolvedValue({
      id: 10,
      cobrancaId: 1,
      valorPago: 500,
      status: 1,
    });

    prisma.pagamento.update.mockResolvedValue({
      id: 10,
      cobrancaId: 1,
      valorPago: 500,
      status: 1,
    });

    prisma.cobranca.findUnique.mockResolvedValue({
      id: 1,
      valor: 500,
      situacao: 'PENDENTE',
      vencimento: new Date('2099-12-31'),
    });

    service = new PagamentoService(
      prisma as unknown as PrismaService,
    );
  });

  describe('Escopo do morador', () => {
    it('deve consultar somente pagamentos dos imóveis autorizados', async () => {
      await service.findAll(
        1, 20, undefined, undefined,
        undefined, undefined, undefined, [1, 2],
      );

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobranca: {
                imovelId: { in: [1, 2] },
              },
            }),
          }),
        );

      expect(prisma.pagamento.count)
        .toHaveBeenCalledWith({
          where: expect.objectContaining({
            cobranca: {
              imovelId: { in: [1, 2] },
            },
          }),
        });
    });

    it('deve priorizar os imóveis do JWT', async () => {
      await service.findAll(
        1, 20, undefined, undefined,
        999, undefined, undefined, [1],
      );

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

    it('deve restringir o acesso quando não existem imóveis autorizados', async () => {
      const resultado = await service.findAll(
        1, 20, undefined, undefined,
        undefined, undefined, undefined, [],
      );

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobranca: {
                imovelId: { in: [] },
              },
            }),
          }),
        );

      expect(resultado).toEqual({
        data: [],
        total: 0,
      });
    });

    it('deve consultar pagamento por ID dentro do escopo', async () => {
      const pagamento = {
        id: 10,
        cobrancaId: 1,
        cobranca: { imovelId: 1 },
      };

      prisma.pagamento.findFirst
        .mockResolvedValue(pagamento);

      const resultado = await service.findOne(10, [1]);

      expect(prisma.pagamento.findFirst)
        .toHaveBeenCalledWith({
          where: {
            id: 10,
            cobranca: {
              imovelId: { in: [1] },
            },
          },
          include: { cobranca: true },
        });

      expect(resultado).toEqual(pagamento);
    });

    it('deve retornar erro para pagamento fora do escopo', async () => {
      prisma.pagamento.findFirst
        .mockResolvedValue(null);

      await expect(
        service.findOne(10, [999]),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.pagamento.findFirst)
        .toHaveBeenCalledWith({
          where: {
            id: 10,
            cobranca: {
              imovelId: { in: [999] },
            },
          },
          include: { cobranca: true },
        });
    });
  });

  describe('Filtros e paginação', () => {
    it('deve filtrar pelo status', async () => {
      await service.findAll(1, 20, 1);

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: 1,
            }),
          }),
        );
    });

    it('deve filtrar pela forma de pagamento', async () => {
      await service.findAll(1, 20, undefined, 'PIX');

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              formaPagamento: 'PIX',
            }),
          }),
        );
    });

    it('deve filtrar pelo imóvel relacionado', async () => {
      await service.findAll(
        1, 20, undefined, undefined, 5,
      );

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobranca: { imovelId: 5 },
            }),
          }),
        );
    });

    it('deve filtrar pelo ID da cobrança', async () => {
      await service.findAll(
        1, 20, undefined, undefined, undefined, 10,
      );

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobrancaId: 10,
            }),
          }),
        );
    });

    it('deve buscar pela observação e descrição', async () => {
      await service.findAll(
        1, 20, undefined, undefined,
        undefined, undefined, 'Taxa',
      );

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              OR: [
                {
                  observacao: {
                    contains: 'Taxa',
                  },
                },
                {
                  cobranca: {
                    descricao: {
                      contains: 'Taxa',
                    },
                  },
                },
              ],
            }),
          }),
        );
    });

    it('deve preservar o escopo ao combinar filtros', async () => {
      await service.findAll(
        1, 20, 1, 'PIX', 999, 10, ' Taxa ', [1],
      );

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: 1,
              formaPagamento: 'PIX',
              cobrancaId: 10,
              cobranca: {
                imovelId: { in: [1] },
              },
              OR: [
                {
                  observacao: {
                    contains: 'Taxa',
                  },
                },
                {
                  cobranca: {
                    descricao: {
                      contains: 'Taxa',
                    },
                  },
                },
              ],
            }),
          }),
        );
    });

    it('deve aplicar a paginação corretamente', async () => {
      await service.findAll(2, 20);

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            skip: 20,
            take: 20,
            orderBy: { id: 'desc' },
          }),
        );
    });

    it('deve incluir a cobrança relacionada', async () => {
      await service.findAll(1, 20);

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            include: { cobranca: true },
          }),
        );
    });
  });

  describe('Recálculo da situação da cobrança', () => {
    it('deve marcar como PAGO quando a soma cobre o valor', async () => {
      prisma.pagamento.findMany.mockResolvedValue([
        { valorPago: 200 },
        { valorPago: 300 },
      ]);

      await service.create(dto);

      expect(prisma.$transaction)
        .toHaveBeenCalledTimes(1);

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 1 },
          data: { situacao: 'PAGO' },
        });
    });

    it('deve marcar como PAGO quando o valor é ultrapassado', async () => {
      prisma.pagamento.findMany.mockResolvedValue([
        { valorPago: 600 },
      ]);

      await service.create(dto);

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 1 },
          data: { situacao: 'PAGO' },
        });
    });

    it('deve manter PENDENTE quando o pagamento é parcial', async () => {
      prisma.pagamento.findMany.mockResolvedValue([
        { valorPago: 200 },
      ]);

      await service.create({
        ...dto,
        valorPago: 200,
      });

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 1 },
          data: { situacao: 'PENDENTE' },
        });
    });

    it('deve marcar como VENCIDO quando o prazo passou', async () => {
      prisma.cobranca.findUnique.mockResolvedValue({
        id: 1,
        valor: 500,
        situacao: 'PENDENTE',
        vencimento: new Date('2000-01-01'),
      });

      prisma.pagamento.findMany.mockResolvedValue([
        { valorPago: 200 },
      ]);

      await service.create({
        ...dto,
        valorPago: 200,
      });

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 1 },
          data: { situacao: 'VENCIDO' },
        });
    });

    it('deve preservar a situação CANCELADO', async () => {
      prisma.cobranca.findUnique.mockResolvedValue({
        id: 1,
        valor: 500,
        situacao: 'CANCELADO',
        vencimento: new Date('2000-01-01'),
      });

      await service.create(dto);

      expect(prisma.cobranca.update)
        .not.toHaveBeenCalled();

      expect(prisma.pagamento.findMany)
        .not.toHaveBeenCalled();
    });

    it('deve considerar somente pagamentos ativos', async () => {
      await service.create(dto);

      expect(prisma.pagamento.findMany)
        .toHaveBeenCalledWith({
          where: {
            cobrancaId: 1,
            status: 1,
          },
          select: {
            valorPago: true,
          },
        });
    });

    it('deve recalcular ao alterar um pagamento', async () => {
      prisma.pagamento.findMany.mockResolvedValue([
        { valorPago: 500 },
      ]);

      await service.update(10, {
        valorPago: 500,
      });

      expect(prisma.$transaction)
        .toHaveBeenCalledTimes(1);

      expect(prisma.pagamento.update)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: 10 },
            data: expect.objectContaining({
              valorPago: 500,
            }),
          }),
        );

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 1 },
          data: { situacao: 'PAGO' },
        });
    });

    it('deve recalcular as duas cobranças ao transferir um pagamento', async () => {
      prisma.pagamento.update.mockResolvedValue({
        id: 10,
        cobrancaId: 2,
        valorPago: 500,
        status: 1,
      });

      prisma.pagamento.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { valorPago: 500 },
        ]);

      await service.update(10, {
        cobrancaId: 2,
      });

      expect(prisma.cobranca.update)
        .toHaveBeenCalledTimes(2);

      expect(prisma.cobranca.update)
        .toHaveBeenNthCalledWith(1, {
          where: { id: 1 },
          data: { situacao: 'PENDENTE' },
        });

      expect(prisma.cobranca.update)
        .toHaveBeenNthCalledWith(2, {
          where: { id: 2 },
          data: { situacao: 'PAGO' },
        });
    });

    it('deve retornar erro ao alterar pagamento inexistente', async () => {
      prisma.pagamento.findUnique
        .mockResolvedValue(null);

      await expect(
        service.update(999, { valorPago: 100 }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.pagamento.update)
        .not.toHaveBeenCalled();
    });
  });

  describe('Exclusão lógica', () => {
    it('deve alterar o status para zero sem excluir fisicamente', async () => {
      prisma.pagamento.update.mockResolvedValue({
        id: 10,
        cobrancaId: 1,
        status: 0,
      });

      const resultado = await service.remove(10);

      expect(prisma.$transaction)
        .toHaveBeenCalledTimes(1);

      expect(prisma.pagamento.update)
        .toHaveBeenCalledWith({
          where: { id: 10 },
          data: { status: 0 },
        });

      expect(prisma.pagamento.delete)
        .not.toHaveBeenCalled();

      expect(resultado.status).toBe(0);
    });

    it('deve recalcular a cobrança após excluir um pagamento', async () => {
      prisma.cobranca.findUnique.mockResolvedValue({
        id: 1,
        valor: 500,
        situacao: 'PAGO',
        vencimento: new Date('2099-12-31'),
      });

      prisma.pagamento.findMany.mockResolvedValue([
        { valorPago: 100 },
      ]);

      await service.remove(10);

      expect(prisma.cobranca.update)
        .toHaveBeenCalledWith({
          where: { id: 1 },
          data: { situacao: 'PENDENTE' },
        });
    });

    it('deve retornar erro ao excluir pagamento inexistente', async () => {
      prisma.pagamento.findUnique
        .mockResolvedValue(null);

      await expect(
        service.remove(999),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.pagamento.update)
        .not.toHaveBeenCalled();
    });
  });
});
