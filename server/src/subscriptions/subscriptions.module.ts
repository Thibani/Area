import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from './entities/subscription.entity';
import { TokenCryptoService } from './token-crypto.service';

@Module({
  imports: [TypeOrmModule.forFeature([Subscription])],
  providers: [TokenCryptoService],
  exports: [TypeOrmModule, TokenCryptoService],
})
export class SubscriptionsModule {}
