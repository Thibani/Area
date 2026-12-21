import { Global, Module } from '@nestjs/common';
import { TokenCipher } from './token-cipher';

/** Global: any module storing a secret at rest can inject TokenCipher. */
@Global()
@Module({ providers: [TokenCipher], exports: [TokenCipher] })
export class CryptoModule {}
