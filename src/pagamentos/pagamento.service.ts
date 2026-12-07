import { estaVencida } from '../common/vencimento.util';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePagamentoDto, UpdatePagamentoDto } from './pagamento.dto';

@Injectable()
export class PagamentoService {
  constructor(private readonly prisma: PrismaService) {}

  private async executarTransacao<T>(
    operacao: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      try {
        return await this.prisma.$transaction(operacao, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable
        });
      } catch (erro) {
        if (
          erro instanceof Prisma.PrismaClientKnownRequestError &&
          erro.code === 'P2034'
        ) {
          if (tentativa === 2) {
            throw new ConflictException(
              'Conflito entre operações simultâneas. Tente novamente.'
            );
          }

          continue;
        }

        throw erro;
      }
    }

    throw new ConflictException(
      'Não foi possível concluir a operação.'
    );
  }

  private async validarCobranca(
    tx: Prisma.TransactionClient,
    cobrancaId: number
  ) {
    const cobranca = await tx.cobranca.findUnique({
      where: { id: cobrancaId }
    });

    if (!cobranca) {
      throw new BadRequestException(
        'A cobrança informada não existe.'
      );
    }

    if (cobranca.situacao === 'CANCELADO') {
      throw new BadRequestException(
        'Não é permitido registrar pagamentos em cobranças canceladas.'
      );
    }

    return cobranca;
  }

  private async validarValorPagamento(
    tx: Prisma.TransactionClient,
    cobrancaId: number,
    valorCobranca: Prisma.Decimal,
    valorPagamento: Prisma.Decimal | number,
    status: number | null,
    pagamentoId?: number
  ) {
    if (status !== 1) {
      return;
    }

    const pagamentos = await tx.pagamento.findMany({
      where: {
        cobrancaId,
        status: 1,
        ...(pagamentoId !== undefined
          ? { id: { not: pagamentoId } }
          : {})
      },
      select: {
        valorPago: true
      }
    });

    const totalPago = pagamentos.reduce(
      (total, pagamento) =>
        total.plus(pagamento.valorPago),
      new Prisma.Decimal(0)
    );

    const novoTotal = totalPago.plus(valorPagamento);

    if (novoTotal.greaterThan(valorCobranca)) {
      throw new BadRequestException(
        'O pagamento ultrapassa o valor devido da cobrança.'
      );
    }
  }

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
        total.plus(pagamento.valorPago),
      new Prisma.Decimal(0)
    );

    let situacao: Prisma.CobrancaUpdateInput['situacao'];

    if (totalPago.greaterThanOrEqualTo(cobranca.valor)) {
      situacao = 'PAGO';
    } else if (estaVencida(cobranca.vencimento)) {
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
    return this.executarTransacao(async (tx) => {
      const cobranca = await this.validarCobranca(
        tx,
        dto.cobrancaId
      );

      const status = dto.status ?? 1;

      await this.validarValorPagamento(
        tx,
        dto.cobrancaId,
        cobranca.valor,
        dto.valorPago,
        status
      );

      const pagamento = await tx.pagamento.create({
        data: {
          ...dto,
          status,
          dataPagamento: new Date(dto.dataPagamento)
        } as Prisma.PagamentoUncheckedCreateInput,
        include: {
          cobranca: true
        }
      });

      await this.recalcularCobranca(
        tx,
        pagamento.cobrancaId
      );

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
      status: status ?? 1,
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
      throw new NotFoundException(
        'Registro não encontrado.'
      );
    }

    return item;
  }

  async update(id: number, dto: UpdatePagamentoDto) {
    return this.executarTransacao(async (tx) => {
      const pagamentoAtual = await tx.pagamento.findUnique({
        where: { id }
      });

      if (!pagamentoAtual) {
        throw new NotFoundException(
          'Registro não encontrado.'
        );
      }

      const cobrancaDestinoId =
        dto.cobrancaId ?? pagamentoAtual.cobrancaId;

      const valorPagamento =
        dto.valorPago ?? pagamentoAtual.valorPago;

      const statusPagamento =
        dto.status ?? pagamentoAtual.status;

      const cobranca = await this.validarCobranca(
        tx,
        cobrancaDestinoId
      );

      await this.validarValorPagamento(
        tx,
        cobrancaDestinoId,
        cobranca.valor,
        valorPagamento,
        statusPagamento,
        id
      );

      const pagamento = await tx.pagamento.update({
        where: { id },
        data: {
          ...dto,
          ...(dto.dataPagamento !== undefined
            ? {
                dataPagamento: new Date(dto.dataPagamento)
              }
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

      if (
        pagamento.cobrancaId !==
        pagamentoAtual.cobrancaId
      ) {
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
    return this.executarTransacao(async (tx) => {
      const pagamentoAtual = await tx.pagamento.findUnique({
        where: { id }
      });

      if (!pagamentoAtual) {
        throw new NotFoundException(
          'Registro não encontrado.'
        );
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