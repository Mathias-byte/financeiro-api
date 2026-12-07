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
import { ApiTags, ApiOperation, ApiBody } from '@nestjs/swagger';
import { CobrancaService } from './cobranca.service';
import { CreateCobrancaDto, UpdateCobrancaDto } from './cobranca.dto';
import { PaginationDto } from '../common/pagination.dto';
import { Roles } from '../auth/roles.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Controller('cobrancas')
@ApiTags('cobrancas')
export class CobrancaController {
  constructor(private readonly service: CobrancaService) {}

  @Post()
  @Roles('SINDICO')
  @ApiOperation({ summary: 'Cadastrar cobranca' })
  create(@Body() dto: CreateCobrancaDto) {
    return this.service.create(dto);
  }

  @Get()
  @Roles('SINDICO', 'MORADOR')
  @ApiOperation({ summary: 'Listar cobrancas' })
  findAll(
    @Query() query: PaginationDto,
    @Req() request: { user: JwtPayload },
  ) {
    const user = request.user;

    return this.service.findAll(
      query.page,
      query.pageSize ?? query.limit,
      query.status,
      query.situacao,
      user.usuarioPerfil === 'SINDICO' ? query.imovelId : undefined,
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
  @ApiBody({
    type: UpdateCobrancaDto,
    examples: {
      exemplo: {
        summary: 'Alterar valor da cobrança',
        value: {
          valor: 650,
        },
      },
    },
  })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCobrancaDto,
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