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
import { BoletoService } from './boleto.service';
import { CreateBoletoDto, UpdateBoletoDto } from './boleto.dto';
import { PaginationDto } from '../common/pagination.dto';
import { Roles } from '../auth/roles.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Controller('boletos')
@ApiTags('boletos')
export class BoletoController {
  constructor(private readonly service: BoletoService) {}

  @Post()
  @Roles('SINDICO')
  @ApiOperation({ summary: 'Cadastrar boleto' })
  create(@Body() dto: CreateBoletoDto) {
    return this.service.create(dto);
  }

  @Get()
  @Roles('SINDICO', 'MORADOR')
  @ApiOperation({ summary: 'Listar boletos' })
  findAll(
    @Query() query: PaginationDto,
    @Req() request: { user: JwtPayload },
  ) {
    const user = request.user;

    return this.service.findAll(
      query.page,
      query.pageSize ?? query.limit,
      query.status,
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
    @Body() dto: UpdateBoletoDto,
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