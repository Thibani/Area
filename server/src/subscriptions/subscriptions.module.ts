import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RegistryModule } from '../registry/registry.module';
import { Subscription } from './entities/subscription.entity';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsRefresher } from './subscriptions.refresher';
import { SubscriptionsService } from './subscriptions.service';
import { TokenCryptoService } from './token-crypto.service';
import { TOKEN_SOURCE } from './token-source';

@Module({
  imports: [TypeOrmModule.forFeature([Subscription]), RegistryModule],
  controllers: [SubscriptionsController],
  providers: [
    TokenCryptoService,
    SubscriptionsService,
    SubscriptionsRefresher,
    { provide: TOKEN_SOURCE, useExisting: SubscriptionsService },
  ],
  // The engine and the hooks only see the TokenSource interface
  exports: [
    TypeOrmModule,
    TokenCryptoService,
    SubscriptionsService,
    TOKEN_SOURCE,
  ],
})
export class SubscriptionsModule {}
