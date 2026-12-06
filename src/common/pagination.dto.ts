
import { Type } from 'class-transformer';
import {
  IsInt,
  Min,
  Max,
  IsOptional,
  IsEnum,
  IsString,
  MaxLength
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SituacaoCobranca, FormaPagamento } from '@prisma/client';

export class PaginationDto {
  @ApiPropertyOptional({ type: Number, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ type: Number, default: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit: number = 20;

  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  pageSize?: number;

  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  status?: number;

  @ApiPropertyOptional({ enum: SituacaoCobranca })
  @IsOptional()
  @IsEnum(SituacaoCobranca)
  situacao?: SituacaoCobranca;

  @ApiPropertyOptional({ enum: FormaPagamento })
  @IsOptional()
  @IsEnum(FormaPagamento)
  formaPagamento?: FormaPagamento;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiPropertyOptional({ type: Number, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4294967295)
  imovelId?: number;

  @ApiPropertyOptional({ type: Number, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4294967295)
  cobrancaId?: number;

  @ApiPropertyOptional({ type: String, example: 'Taxa' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  busca?: string;
}
