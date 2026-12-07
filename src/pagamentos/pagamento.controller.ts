import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  ParseIntPipe,
  HttpCode,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PagamentoService } from './pagamento.service';
import { CreatePagamentoDto, UpdatePagamentoDto } from './pagamento.dto';
import { PaginationDto } from '../common/pagination.dto';
import { Roles } from '../auth/roles.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Controller('pagamentos')
@ApiTags('pagamentos')
export class PagamentoController {
  constructor(private readonly service: PagamentoService) {}

  @Post()
  @Roles('SINDICO')
  @ApiOperation({ summary: 'Cadastrar pagamento' })
  create(@Body() dto: CreatePagamentoDto) {
    return this.service.create(dto);
  }

  @Get()
  @Roles('SINDICO', 'MORADOR')
  @ApiOperation({ summary: 'Listar pagamentos' })
  findAll(
    @Query() query: PaginationDto,
    @Req() request: { user: JwtPayload },
  ) {
    const user = request.user;

    return this.service.findAll(
      query.page,
      query.pageSize ?? query.limit,
      query.status,
      query.formaPagamento,
      user.usuarioPerfil === 'SINDICO' ? query.imovelId : undefined,
      query.cobrancaId,
      query.busca,
      user.usuarioPerfil === 'MORADOR'
        ? (user.imovelIds ?? [])
        : undefined,
    );
  }

  @Get(':id')
  @Roles('SINDICO', 'MORADOR')
  @ApiOperation({ summary: 'Consultar pelo ID' })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: { user: JwtPayload },
  ) {
    const user = request.user;

    return this.service.findOne(
      id,
      user.usuarioPerfil === 'MORADOR'
        ? (user.imovelIds ?? [])
        : undefined,
    );
  }

  @Patch(':id')
  @Roles('SINDICO')
  @ApiOperation({ summary: 'Alterar registro' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePagamentoDto,
  ) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles('SINDICO')
  @HttpCode(204)
  @ApiOperation({ summary: 'Excluir registro' })
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.service.remove(id);
  }
}