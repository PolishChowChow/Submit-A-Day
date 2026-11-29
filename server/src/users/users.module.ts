import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { OAuthAccount } from './oauth-account.entity.js';
import { User } from './user.entity.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, OAuthAccount])],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
