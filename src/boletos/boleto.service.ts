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
    } as Prisma.BoletoUncheckedCreateInput
  });
}
  async findAll(
  page: number,
  limit: number,
  status?: number
) {
  const where: Prisma.BoletoWhereInput = {
    status
  };

  const [data, total] = await Promise.all([
    this.prisma.boleto.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { id: 'desc' }
    }),
    this.prisma.boleto.count({ where })
  ]);

  return { data, total };
}
  async findOne(id: number) {
    const item = await this.prisma.boleto.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Registro não encontrado.');
    return item;
  }
  update(id: number, dto: UpdateBoletoDto) {
    return this.prisma.boleto.update({ where: { id }, data: { ...dto } as Prisma.BoletoUncheckedUpdateInput });
  }
  remove(id: number) { return this.prisma.boleto.delete({ where: { id } }); }
}
