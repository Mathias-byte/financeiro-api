import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCobrancaDto, UpdateCobrancaDto } from './cobranca.dto';
import { inicioDiaAtual } from '../common/vencimento.util';

@Injectable()
export class CobrancaService {
  constructor(private readonly prisma: PrismaService) {}

  private async atualizarCobrancasVencidas(
    filtro: Prisma.CobrancaWhereInput = {},
    banco: Prisma.TransactionClient = this.prisma
  ) {
    const hoje = inicioDiaAtual();

    await banco.cobranca.updateMany({
      where: {
        AND: [
          filtro,
          {
            status: 1,
            situacao: 'PENDENTE',
            vencimento: {
              lt: hoje
            }
          }
        ]
      },
      data: {
        situacao: 'VENCIDO'
      }
    });

    await banco.cobranca.updateMany({
      where: {
        AND: [
          filtro,
          {
            status: 1,
            situacao: 'VENCIDO',
            vencimento: {
              gte: hoje
            }
          }
        ]
      },
      data: {
        situacao: 'PENDENTE'
      }
    });
  }

  async create(dto: CreateCobrancaDto) {
    return this.prisma.$transaction(async tx => {
      const item = await tx.cobranca.create({
        data: {
          ...dto,
          status: dto.status ?? 1,
          competencia: new Date(dto.competencia),
          vencimento: new Date(dto.vencimento)
        },
        include: {
          boleto: true
        }
      });

      await this.atualizarCobrancasVencidas(
        { id: item.id },
        tx
      );

      return tx.cobranca.findUniqueOrThrow({
        where: { id: item.id },
        include: {
          boleto: true
        }
      });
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

    await this.atualizarCobrancasVencidas({
      imovelId:
        imovelIds !== undefined
          ? { in: imovelIds }
          : imovelId
    });

    const where: Prisma.CobrancaWhereInput = {
      status: status ?? 1,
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
    await this.atualizarCobrancasVencidas({
      id,
      ...(imovelIds !== undefined
        ? { imovelId: { in: imovelIds } }
        : {})
    });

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

  async update(id: number, dto: UpdateCobrancaDto) {
    return this.prisma.$transaction(async tx => {
      await tx.cobranca.update({
        where: { id },
        data: {
          ...dto,
          ...(dto.competencia !== undefined
            ? { competencia: new Date(dto.competencia) }
            : {}),
          ...(dto.vencimento !== undefined
            ? { vencimento: new Date(dto.vencimento) }
            : {})
        } as Prisma.CobrancaUncheckedUpdateInput
      });

      await this.atualizarCobrancasVencidas(
        { id },
        tx
      );

      return tx.cobranca.findUniqueOrThrow({
        where: { id },
        include: {
          boleto: true
        }
      });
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