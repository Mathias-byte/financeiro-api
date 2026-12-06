import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBoletoDto, UpdateBoletoDto } from './boleto.dto';

@Injectable()
export class BoletoService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateBoletoDto) {
    return this.prisma.boleto.upsert({
      where: {
        cobrancaId: dto.cobrancaId
      },
      update: {},
      create: {
        ...dto
      } as Prisma.BoletoUncheckedCreateInput,
      include: {
        cobranca: true
      }
    });
  }

  async findAll(
    page: number,
    limit: number,
    status?: number,
    imovelId?: number,
    cobrancaId?: number,
    busca?: string,
    imovelIds?: number[]
  ) {
    const termo = busca?.trim();

    const where: Prisma.BoletoWhereInput = {
      status,
      cobrancaId,
      ...(imovelIds !== undefined
        ? {
            cobranca: {
              imovelId: {
                in: imovelIds
              }
            }
          }
        : imovelId !== undefined
          ? {
              cobranca: {
                imovelId
              }
            }
          : {}),
      ...(termo
        ? {
            OR: [
              {
                codigoBarras: {
                  contains: termo
                }
              },
              {
                linhaDigitavel: {
                  contains: termo
                }
              },
              {
                cobranca: {
                  descricao: {
                    contains: termo
                  }
                }
              }
            ]
          }
        : {})
    };

    const [data, total] = await Promise.all([
      this.prisma.boleto.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'desc' },
        include: {
          cobranca: true
        }
      }),
      this.prisma.boleto.count({ where })
    ]);

    return { data, total };
  }

  async findOne(id: number, imovelIds?: number[]) {
    const item = await this.prisma.boleto.findFirst({
      where: {
        id,
        ...(imovelIds !== undefined
          ? {
              cobranca: {
                imovelId: {
                  in: imovelIds
                }
              }
            }
          : {})
      },
      include: {
        cobranca: true
      }
    });

    if (!item) {
      throw new NotFoundException('Registro não encontrado.');
    }

    return item;
  }

  update(id: number, dto: UpdateBoletoDto) {
    return this.prisma.boleto.update({
      where: { id },
      data: {
        ...dto
      } as Prisma.BoletoUncheckedUpdateInput,
      include: {
        cobranca: true
      }
    });
  }

  remove(id: number) {
    return this.prisma.boleto.update({
      where: { id },
      data: {
        status: 0
      }
    });
  }
}