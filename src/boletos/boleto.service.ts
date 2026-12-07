import {
  ConflictException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBoletoDto, UpdateBoletoDto } from './boleto.dto';

@Injectable()
export class BoletoService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateBoletoDto) {
    const existente = await this.prisma.boleto.findFirst({
      where: { cobrancaId: dto.cobrancaId }
    });

    if (existente && existente.status !== 0) {
      throw new ConflictException(
        'Esta cobrança já possui boleto.'
      );
    }

    if (existente) {
      // A cobrança só pode ter um boleto no banco, e a exclusão é lógica
      // (status = 0). O boleto excluído é reativado com os novos dados.
      return this.prisma.boleto.update({
        where: { id: existente.id },
        data: {
          codigoBarras: dto.codigoBarras ?? null,
          linhaDigitavel: dto.linhaDigitavel ?? null,
          urlPdf: dto.urlPdf ?? null,
          dataEmissao: new Date(),
          status: dto.status ?? 1
        },
        include: {
          cobranca: true
        }
      });
    }

    return this.prisma.boleto.create({
      data: {
        ...dto,
        status: dto.status ?? 1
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
      status: status ?? 1,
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