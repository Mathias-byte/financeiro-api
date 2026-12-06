import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCobrancaDto, UpdateCobrancaDto } from './cobranca.dto';

@Injectable()
export class CobrancaService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateCobrancaDto) {
    return this.prisma.cobranca.create({
      data: {
        ...dto,
        competencia: new Date(dto.competencia),
        vencimento: new Date(dto.vencimento)
      },
      include: {
        boleto: true
      }
    });
  }

  async findAll(
    page: number,
    limit: number,
    status?: number,
    situacao?: Prisma.CobrancaWhereInput['situacao'],
    imovelId?: number,
    busca?: string,
    imovelIds?: number[]
  ) {
    const termo = busca?.trim();

    const where: Prisma.CobrancaWhereInput = {
      status,
      situacao,
      imovelId:
        imovelIds !== undefined
          ? { in: imovelIds }
          : imovelId,
      ...(termo
        ? {
            descricao: {
              contains: termo
            }
          }
        : {})
    };

    const [data, total] = await Promise.all([
      this.prisma.cobranca.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'desc' },
        include: {
          boleto: true
        }
      }),
      this.prisma.cobranca.count({ where })
    ]);

    return { data, total };
  }

  async findOne(id: number, imovelIds?: number[]) {
    const item = await this.prisma.cobranca.findFirst({
      where: {
        id,
        ...(imovelIds !== undefined
          ? { imovelId: { in: imovelIds } }
          : {})
      },
      include: {
        boleto: true
      }
    });

    if (!item) {
      throw new NotFoundException('Registro não encontrado.');
    }

    return item;
  }

  update(id: number, dto: UpdateCobrancaDto) {
    return this.prisma.cobranca.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.competencia !== undefined
          ? { competencia: new Date(dto.competencia) }
          : {}),
        ...(dto.vencimento !== undefined
          ? { vencimento: new Date(dto.vencimento) }
          : {})
      } as Prisma.CobrancaUncheckedUpdateInput,
      include: {
        boleto: true
      }
    });
  }

  remove(id: number) {
    return this.prisma.cobranca.update({
      where: { id },
      data: {
        status: 0
      }
    });
  }
}