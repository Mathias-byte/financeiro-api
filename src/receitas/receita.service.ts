import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReceitaDto, UpdateReceitaDto } from './receita.dto';

@Injectable()
export class ReceitaService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateReceitaDto) {
    return this.prisma.receita.create({
      data: {
        ...dto,
        status: dto.status ?? 1,
        ...(dto.data !== undefined
          ? { data: new Date(dto.data) }
          : {})
      } as Prisma.ReceitaUncheckedCreateInput
    });
  }

  async findAll(
    page: number,
    limit: number,
    status?: number,
    categoria?: string,
    busca?: string
  ) {
    const termo = busca?.trim();

    const where: Prisma.ReceitaWhereInput = {
      status: status ?? 1,
      categoria,
      ...(termo
        ? {
            OR: [
              {
                descricao: {
                  contains: termo
                }
              },
              {
                categoria: {
                  contains: termo
                }
              }
            ]
          }
        : {})
    };

    const [data, total] = await Promise.all([
      this.prisma.receita.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'desc' }
      }),
      this.prisma.receita.count({ where })
    ]);

    return { data, total };
  }

  async findOne(id: number) {
    const item = await this.prisma.receita.findUnique({
      where: { id }
    });

    if (!item) {
      throw new NotFoundException('Registro não encontrado.');
    }

    return item;
  }

  update(id: number, dto: UpdateReceitaDto) {
    return this.prisma.receita.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.data !== undefined
          ? { data: new Date(dto.data) }
          : {})
      } as Prisma.ReceitaUncheckedUpdateInput
    });
  }

  remove(id: number) {
    return this.prisma.receita.update({
      where: { id },
      data: {
        status: 0
      }
    });
  }
}