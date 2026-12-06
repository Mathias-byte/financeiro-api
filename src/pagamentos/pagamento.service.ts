import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePagamentoDto, UpdatePagamentoDto } from './pagamento.dto';

@Injectable()
export class PagamentoService {
  constructor(private readonly prisma: PrismaService) {}

  private async recalcularCobranca(
    tx: Prisma.TransactionClient,
    cobrancaId: number
  ) {
    const cobranca = await tx.cobranca.findUnique({
      where: { id: cobrancaId }
    });

    if (!cobranca || cobranca.situacao === 'CANCELADO') {
      return;
    }

    const pagamentos = await tx.pagamento.findMany({
      where: {
        cobrancaId,
        status: 1
      },
      select: {
        valorPago: true
      }
    });

    const totalPago = pagamentos.reduce(
      (total, pagamento) =>
        total + Number(pagamento.valorPago),
      0
    );

    const valorCobranca = Number(cobranca.valor);

    let situacao: Prisma.CobrancaUpdateInput['situacao'];

    if (totalPago >= valorCobranca) {
      situacao = 'PAGO';
    } else if (new Date(cobranca.vencimento) < new Date()) {
      situacao = 'VENCIDO';
    } else {
      situacao = 'PENDENTE';
    }

    await tx.cobranca.update({
      where: { id: cobrancaId },
      data: { situacao }
    });
  }

  async create(dto: CreatePagamentoDto) {
    return this.prisma.$transaction(async (tx) => {
      const pagamento = await tx.pagamento.create({
        data: {
          ...dto,
          ...(dto.dataPagamento !== undefined
            ? { dataPagamento: new Date(dto.dataPagamento) }
            : {})
        } as Prisma.PagamentoUncheckedCreateInput,
        include: {
          cobranca: true
        }
      });

      await this.recalcularCobranca(tx, pagamento.cobrancaId);

      return tx.pagamento.findUnique({
        where: { id: pagamento.id },
        include: {
          cobranca: true
        }
      });
    });
  }

  async findAll(
    page: number,
    limit: number,
    status?: number,
    formaPagamento?: Prisma.PagamentoWhereInput['formaPagamento'],
    imovelId?: number,
    cobrancaId?: number,
    busca?: string,
    imovelIds?: number[]
  ) {
    const termo = busca?.trim();

    const where: Prisma.PagamentoWhereInput = {
      status,
      formaPagamento,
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
                observacao: {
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
      this.prisma.pagamento.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'desc' },
        include: {
          cobranca: true
        }
      }),
      this.prisma.pagamento.count({ where })
    ]);

    return { data, total };
  }

  async findOne(id: number, imovelIds?: number[]) {
    const item = await this.prisma.pagamento.findFirst({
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

  async update(id: number, dto: UpdatePagamentoDto) {
    return this.prisma.$transaction(async (tx) => {
      const pagamentoAtual = await tx.pagamento.findUnique({
        where: { id }
      });

      if (!pagamentoAtual) {
        throw new NotFoundException('Registro não encontrado.');
      }

      const pagamento = await tx.pagamento.update({
        where: { id },
        data: {
          ...dto,
          ...(dto.dataPagamento !== undefined
            ? { dataPagamento: new Date(dto.dataPagamento) }
            : {})
        } as Prisma.PagamentoUncheckedUpdateInput,
        include: {
          cobranca: true
        }
      });

      await this.recalcularCobranca(
        tx,
        pagamentoAtual.cobrancaId
      );

      if (pagamento.cobrancaId !== pagamentoAtual.cobrancaId) {
        await this.recalcularCobranca(
          tx,
          pagamento.cobrancaId
        );
      }

      return tx.pagamento.findUnique({
        where: { id },
        include: {
          cobranca: true
        }
      });
    });
  }

  async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const pagamentoAtual = await tx.pagamento.findUnique({
        where: { id }
      });

      if (!pagamentoAtual) {
        throw new NotFoundException('Registro não encontrado.');
      }

      const pagamento = await tx.pagamento.update({
        where: { id },
        data: {
          status: 0
        }
      });

      await this.recalcularCobranca(
        tx,
        pagamentoAtual.cobrancaId
      );

      return pagamento;
    });
  }
}