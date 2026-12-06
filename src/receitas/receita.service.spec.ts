
import 'reflect-metadata';
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { ReceitaService } from './receita.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('ReceitaService', () => {
  let service: ReceitaService;

  const prisma = {
    receita: {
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

    prisma.receita.findMany.mockResolvedValue([]);
    prisma.receita.count.mockResolvedValue(0);

    service = new ReceitaService(
      prisma as unknown as PrismaService,
    );
  });

  describe('Filtros e paginação', () => {
    it('deve filtrar pelo status', async () => {
      await service.findAll(1, 20, 1);

      expect(prisma.receita.findMany)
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
        1, 20, undefined, 'Outros',
      );

      expect(prisma.receita.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              categoria: 'Outros',
            }),
          }),
        );
    });

    it('deve buscar pela descrição e categoria', async () => {
      await service.findAll(
        1, 20, undefined, undefined, 'Aluguel',
      );

      expect(prisma.receita.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              OR: [
                {
                  descricao: {
                    contains: 'Aluguel',
                  },
                },
                {
                  categoria: {
                    contains: 'Aluguel',
                  },
                },
              ],
            }),
          }),
        );
    });

    it('deve combinar status, categoria e busca', async () => {
      await service.findAll(
        1, 20, 1, 'Outros', '  Aluguel  ',
      );

      const where = {
        status: 1,
        categoria: 'Outros',
        OR: [
          {
            descricao: {
              contains: 'Aluguel',
            },
          },
          {
            categoria: {
              contains: 'Aluguel',
            },
          },
        ],
      };

      expect(prisma.receita.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({ where }),
        );

      expect(prisma.receita.count)
        .toHaveBeenCalledWith({ where });
    });

    it('deve ignorar busca contendo somente espaços', async () => {
      await service.findAll(
        1, 20, undefined, undefined, '   ',
      );

      const consulta =
        prisma.receita.findMany.mock.calls[0][0];

      expect(consulta.where)
        .not.toHaveProperty('OR');
    });

    it('deve aplicar a paginação corretamente', async () => {
      await service.findAll(2, 20);

      expect(prisma.receita.findMany)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            skip: 20,
            take: 20,
            orderBy: { id: 'desc' },
          }),
        );
    });

    it('deve retornar os registros e o total', async () => {
      const receitas = [
        { id: 1, valor: 150, status: 1 },
        { id: 2, valor: 200, status: 1 },
      ];

      prisma.receita.findMany
        .mockResolvedValue(receitas);

      prisma.receita.count
        .mockResolvedValue(2);

      const resultado = await service.findAll(
        1, 20,
      );

      expect(resultado).toEqual({
        data: receitas,
        total: 2,
      });
    });
  });

  describe('Consulta por ID', () => {
    it('deve retornar uma receita existente', async () => {
      const receita = {
        id: 10,
        valor: 150,
        status: 1,
      };

      prisma.receita.findUnique
        .mockResolvedValue(receita);

      const resultado = await service.findOne(10);

      expect(prisma.receita.findUnique)
        .toHaveBeenCalledWith({
          where: { id: 10 },
        });

      expect(resultado).toEqual(receita);
    });

    it('deve retornar erro para receita inexistente', async () => {
      prisma.receita.findUnique
        .mockResolvedValue(null);

      await expect(
        service.findOne(999),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Exclusão lógica', () => {
    it('deve alterar o status para zero sem excluir fisicamente', async () => {
      prisma.receita.update.mockResolvedValue({
        id: 10,
        status: 0,
      });

      const resultado = await service.remove(10);

      expect(prisma.receita.update)
        .toHaveBeenCalledWith({
          where: { id: 10 },
          data: { status: 0 },
        });

      expect(prisma.receita.delete)
        .not.toHaveBeenCalled();

      expect(resultado).toEqual({
        id: 10,
        status: 0,
      });
    });
  });
});
