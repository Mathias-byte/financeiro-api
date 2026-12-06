import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';

import { PrismaModule } from './prisma/prisma.module';
import { CobrancaModule } from './cobrancas/cobranca.module';
import { BoletoModule } from './boletos/boleto.module';
import { PagamentoModule } from './pagamentos/pagamento.module';
import { ReceitaModule } from './receitas/receita.module';
import { DespesaModule } from './despesas/despesa.module';
import { HealthModule } from './health/health.module';

import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    CobrancaModule,
    BoletoModule,
    PagamentoModule,
    ReceitaModule,
    DespesaModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}