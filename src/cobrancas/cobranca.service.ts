import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCobrancaDto, UpdateCobrancaDto } from './cobranca.dto';
@Injectable()
export class CobrancaService {
  constructor(private readonly prisma: PrismaService) {}
  create(dto: CreateCobrancaDto) {
  const competencia = new Date(dto.competencia);

  return this.prisma.cobranca.upsert({
    where: {
      imovelId_competencia: {
        imovelId: dto.imovelId,
        competencia: competencia
      }
    },
    update: {},
    create: {
      ...dto,
      competencia: competencia,
      vencimento: new Date(dto.vencimento)
    }
  });
}
  async findAll(
  page: number,
  limit: number,
  status?: number,
  situacao?: Prisma.CobrancaWhereInput['situacao']
) {
  const where: Prisma.CobrancaWhereInput = {
    status,
    situacao
  };

  const [data, total] = await Promise.all([
    this.prisma.cobranca.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { id: 'desc' }
    }),
    this.prisma.cobranca.count({ where })
  ]);

  return { data, total };
}
  async findOne(id: number) {
    const item = await this.prisma.cobranca.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Registro não encontrado.');
    return item;
  }
  update(id: number, dto: UpdateCobrancaDto) {
    return this.prisma.cobranca.update({ where: { id }, data: { ...dto, ...(dto.competencia !== undefined ? { competencia: new Date(dto.competencia) } : {}), ...(dto.vencimento !== undefined ? { vencimento: new Date(dto.vencimento) } : {}) } as Prisma.CobrancaUncheckedUpdateInput });
  }
  remove(id: number) { return this.prisma.cobranca.delete({ where: { id } }); }
}
