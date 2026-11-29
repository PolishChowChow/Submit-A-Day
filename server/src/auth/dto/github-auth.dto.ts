import {
  IsNotEmpty,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

/** Body of POST /auth/github and /auth/github/link: what the app got back from GitHub. */
export class GitHubAuthDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  redirectUri: string;

  // RFC 7636: 43–128 characters from the unreserved set. PKCE is required, not optional.
  @IsString()
  @Length(43, 128)
  @Matches(/^[A-Za-z0-9\-._~]+$/, { message: 'codeVerifier is malformed' })
  codeVerifier: string;
}
