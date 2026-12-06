
import 'reflect-metadata';
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { DespesaService } from './despesa.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('DespesaService', () => {
  let service: DespesaService;

  const prisma = {
    despesa: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.despesa.findMany.mockResolvedValue([]);
    prisma.despesa.count.mockResolvedValue(0);

    service = new DespesaService(
      prisma as unknown as PrismaService,
    );
  });

  describe('Filtros e paginação', () => {
    it('deve filtrar pelo status', async () => {
      await service.findAll(1, 20, 1);

      expect(prisma.despesa.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: 1,
            }),
          }),
        );
    });

    it('deve filtrar pela categoria', async () => {
      await service.findAll(
        1, 20, undefined, 'Manutenção',
      );

      expect(prisma.despesa.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              categoria: 'Manutenção',
            }),
          }),
        );
    });

    it('deve buscar pela descrição e categoria', async () => {
      await service.findAll(
        1, 20, undefined, undefined, 'Limpeza',
      );

      expect(prisma.despesa.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              OR: [
                {
                  descricao: {
                    contains: 'Limpeza',
                  },
                },
                {
                  categoria: {
                    contains: 'Limpeza',
                  },
                },
              ],
            }),
          }),
        );
    });

    it('deve combinar status, categoria e busca', async () => {
      await service.findAll(
        1, 20, 1, 'Manutenção', '  Limpeza  ',
      );

      const where = {
        status: 1,
        categoria: 'Manutenção',
        OR: [
          {
            descricao: {
              contains: 'Limpeza',
            },
          },
          {
            categoria: {
              contains: 'Limpeza',
            },
          },
        ],
      };

      expect(prisma.despesa.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({ where }),
        );

      expect(prisma.despesa.count)
        .toHaveBeenCalledWith({ where });
    });

    it('deve ignorar busca contendo somente espaços', async () => {
      await service.findAll(
        1, 20, undefined, undefined, '   ',
      );

      const consulta =
        prisma.despesa.findMany.mock.calls[0][0];

      expect(consulta.where)
        .not.toHaveProperty('OR');
    });

    it('deve aplicar a paginação corretamente', async () => {
      await service.findAll(2, 20);

      expect(prisma.despesa.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            skip: 20,
            take: 20,
            orderBy: { id: 'desc' },
          }),
        );
    });

    it('deve retornar os registros e o total', async () => {
      const despesas = [
        { id: 1, valor: 150, status: 1 },
        { id: 2, valor: 200, status: 1 },
      ];

      prisma.despesa.findMany
        .mockResolvedValue(despesas);

      prisma.despesa.count
        .mockResolvedValue(2);

      const resultado = await service.findAll(
        1, 20,
      );

      expect(resultado).toEqual({
        data: despesas,
        total: 2,
      });
    });
  });

  describe('Consulta por ID', () => {
    it('deve retornar uma despesa existente', async () => {
      const despesa = {
        id: 10,
        valor: 200,
        status: 1,
      };

      prisma.despesa.findUnique
        .mockResolvedValue(despesa);

      const resultado = await service.findOne(10);

      expect(prisma.despesa.findUnique)
        .toHaveBeenCalledWith({
          where: { id: 10 },
        });

      expect(resultado).toEqual(despesa);
    });

    it('deve retornar erro para despesa inexistente', async () => {
      prisma.despesa.findUnique
        .mockResolvedValue(null);

      await expect(
        service.findOne(999),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Exclusão lógica', () => {
    it('deve alterar o status para zero sem excluir fisicamente', async () => {
      prisma.despesa.update.mockResolvedValue({
        id: 10,
        status: 0,
      });

      const resultado = await service.remove(10);

      expect(prisma.despesa.update)
        .toHaveBeenCalledWith({
          where: { id: 10 },
          data: { status: 0 },
        });

      expect(prisma.despesa.delete)
        .not.toHaveBeenCalled();

      expect(resultado).toEqual({
        id: 10,
        status: 0,
      });
    });
  });
});
