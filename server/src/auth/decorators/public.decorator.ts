import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

// Routes marked @Public() don't need a JWT
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
