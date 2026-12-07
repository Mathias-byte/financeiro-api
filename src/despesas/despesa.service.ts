import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDespesaDto, UpdateDespesaDto } from './despesa.dto';

@Injectable()
export class DespesaService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateDespesaDto) {
    return this.prisma.despesa.create({
      data: {
        ...dto,
        status: dto.status ?? 1,
        ...(dto.data !== undefined
          ? { data: new Date(dto.data) }
          : {})
      } as Prisma.DespesaUncheckedCreateInput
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

    const where: Prisma.DespesaWhereInput = {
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
      this.prisma.despesa.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'desc' }
      }),
      this.prisma.despesa.count({ where })
    ]);

    return { data, total };
  }

  async findOne(id: number) {
    const item = await this.prisma.despesa.findUnique({
      where: { id }
    });

    if (!item) {
      throw new NotFoundException('Registro não encontrado.');
    }

    return item;
  }

  update(id: number, dto: UpdateDespesaDto) {
    return this.prisma.despesa.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.data !== undefined
          ? { data: new Date(dto.data) }
          : {})
      } as Prisma.DespesaUncheckedUpdateInput
    });
  }

  remove(id: number) {
    return this.prisma.despesa.update({
      where: { id },
      data: {
        status: 0
      }
    });
  }
}