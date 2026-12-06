
import 'reflect-metadata';
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { CobrancaService } from './cobranca.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('CobrancaService', () => {
  let service: CobrancaService;

  const prisma = {
    cobranca: {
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

    prisma.cobranca.findMany.mockResolvedValue([]);
    prisma.cobranca.count.mockResolvedValue(0);

    service = new CobrancaService(
      prisma as unknown as PrismaService,
    );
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
});
