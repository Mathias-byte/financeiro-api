
import 'reflect-metadata';
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { BoletoService } from './boleto.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('BoletoService', () => {
  let service: BoletoService;

  const prisma = {
    boleto: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.boleto.findMany.mockResolvedValue([]);
    prisma.boleto.count.mockResolvedValue(0);

    service = new BoletoService(
      prisma as unknown as PrismaService,
    );
  });

  describe('Escopo do morador', () => {
    it('deve consultar somente boletos dos imóveis autorizados', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        undefined,
        undefined,
        [1, 2],
      );

      expect(prisma.boleto.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobranca: {
                imovelId: { in: [1, 2] },
              },
            }),
          }),
        );

      expect(prisma.boleto.count)
        .toHaveBeenCalledWith({
          where: expect.objectContaining({
            cobranca: {
              imovelId: { in: [1, 2] },
            },
          }),
        });
    });

    it('deve priorizar os imóveis do JWT sobre o filtro do cliente', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        999,
        undefined,
        undefined,
        [1],
      );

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

      expect(prisma.boleto.findMany)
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

    it('deve consultar boleto por ID dentro do escopo autorizado', async () => {
      const boleto = {
        id: 10,
        cobrancaId: 5,
        cobranca: {
          imovelId: 1,
        },
      };

      prisma.boleto.findFirst
        .mockResolvedValue(boleto);

      const resultado = await service.findOne(
        10,
        [1],
      );

      expect(prisma.boleto.findFirst)
        .toHaveBeenCalledWith({
          where: {
            id: 10,
            cobranca: {
              imovelId: { in: [1] },
            },
          },
          include: {
            cobranca: true,
          },
        });

      expect(resultado).toEqual(boleto);
    });

    it('deve retornar erro quando o boleto não pertence ao escopo', async () => {
      prisma.boleto.findFirst
        .mockResolvedValue(null);

      await expect(
        service.findOne(10, [999]),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.boleto.findFirst)
        .toHaveBeenCalledWith({
          where: {
            id: 10,
            cobranca: {
              imovelId: { in: [999] },
            },
          },
          include: {
            cobranca: true,
          },
        });
    });
  });

  describe('Exclusão lógica', () => {
    it('deve alterar o status para zero sem excluir fisicamente', async () => {
      prisma.boleto.update.mockResolvedValue({
        id: 10,
        status: 0,
      });

      const resultado = await service.remove(10);

      expect(prisma.boleto.update)
        .toHaveBeenCalledWith({
          where: { id: 10 },
          data: { status: 0 },
        });

      expect(prisma.boleto.delete)
        .not.toHaveBeenCalled();

      expect(resultado).toEqual({
        id: 10,
        status: 0,
      });
    });
  });

  describe('Filtros e paginação', () => {
    it('deve filtrar pelo status', async () => {
      await service.findAll(1, 20, 1);

      expect(prisma.boleto.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: 1,
            }),
          }),
        );
    });

    it('deve filtrar pelo imóvel relacionado', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        5,
      );

      expect(prisma.boleto.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobranca: {
                imovelId: 5,
              },
            }),
          }),
        );
    });

    it('deve filtrar pelo ID da cobrança', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        10,
      );

      expect(prisma.boleto.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              cobrancaId: 10,
            }),
          }),
        );
    });

    it('deve buscar pelo código de barras, linha digitável e descrição', async () => {
      await service.findAll(
        1,
        20,
        undefined,
        undefined,
        undefined,
        '12345',
      );

      expect(prisma.boleto.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              OR: [
                {
                  codigoBarras: {
                    contains: '12345',
                  },
                },
                {
                  linhaDigitavel: {
                    contains: '12345',
                  },
                },
                {
                  cobranca: {
                    descricao: {
                      contains: '12345',
                    },
                  },
                },
              ],
            }),
          }),
        );
    });

    it('deve preservar o escopo do morador ao combinar filtros e busca', async () => {
      await service.findAll(
        1,
        20,
        1,
        999,
        10,
        '  Taxa  ',
        [1],
      );

      expect(prisma.boleto.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: 1,
              cobrancaId: 10,
              cobranca: {
                imovelId: { in: [1] },
              },
              OR: [
                {
                  codigoBarras: {
                    contains: 'Taxa',
                  },
                },
                {
                  linhaDigitavel: {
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

      expect(prisma.boleto.findMany)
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

      expect(prisma.boleto.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            include: {
              cobranca: true,
            },
          }),
        );
    });
  });
  describe('Criação com exclusão lógica', () => {
    it('deve criar o boleto quando a cobrança ainda não tem boleto', async () => {
      prisma.boleto.findFirst.mockResolvedValue(null);
      prisma.boleto.create.mockResolvedValue({ id: 1 });

      await service.create({ cobrancaId: 5 });

      expect(prisma.boleto.findFirst)
        .toHaveBeenCalledWith({
          where: { cobrancaId: 5 },
        });

      expect(prisma.boleto.create)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              cobrancaId: 5,
              status: 1,
            }),
          }),
        );

      expect(prisma.boleto.update)
        .not.toHaveBeenCalled();
    });

    it('deve recusar com 409 quando a cobrança já tem boleto ativo', async () => {
      prisma.boleto.findFirst.mockResolvedValue({
        id: 1,
        cobrancaId: 5,
        status: 1,
      });

      await expect(service.create({ cobrancaId: 5 }))
        .rejects
        .toBeInstanceOf(ConflictException);

      expect(prisma.boleto.create)
        .not.toHaveBeenCalled();
    });

    it('deve reativar o boleto excluído com os novos dados', async () => {
      prisma.boleto.findFirst.mockResolvedValue({
        id: 1,
        cobrancaId: 5,
        status: 0,
      });
      prisma.boleto.update.mockResolvedValue({ id: 1 });

      await service.create({
        cobrancaId: 5,
        linhaDigitavel: 'NOVA-LINHA',
      });

      expect(prisma.boleto.create)
        .not.toHaveBeenCalled();

      expect(prisma.boleto.update)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: 1 },
            data: expect.objectContaining({
              codigoBarras: null,
              linhaDigitavel: 'NOVA-LINHA',
              urlPdf: null,
              status: 1,
            }),
          }),
        );
    });
  });
});
