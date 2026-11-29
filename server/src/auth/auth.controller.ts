import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';

import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { AuthService } from './auth.service.js';
import { SignInDto, SignUpDto } from './dto/auth.dto.js';
import { GitHubAuthDto } from './dto/github-auth.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() body: SignUpDto) {
    return this.auth.signUp(body);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: SignInDto) {
    return this.auth.signIn(body);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  /** Sign in (or sign up) with a GitHub authorization code. */
  @Public()
  @Post('github')
  @HttpCode(HttpStatus.OK)
  github(@Body() body: GitHubAuthDto) {
    return this.auth.signInWithGitHub(body);
  }

  /** Connect GitHub to the signed-in account. */
  @Post('github/link')
  @HttpCode(HttpStatus.OK)
  linkGitHub(@CurrentUser() user: AuthUser, @Body() body: GitHubAuthDto) {
    return this.auth.linkGitHub(user.id, body);
  }

  /** Disconnect GitHub (refused when it's the account's only way to sign in). */
  @Delete('github')
  unlinkGitHub(@CurrentUser() user: AuthUser) {
    return this.auth.unlinkGitHub(user.id);
  }
}
