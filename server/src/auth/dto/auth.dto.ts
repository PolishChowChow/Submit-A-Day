import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

// Rules mirror mobile/src/features/auth/validation.ts; the server is the one that enforces them.

export class SignInDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Enter a valid email' })
  @MaxLength(254)
  email: string;

  // No MinLength here: a short password should fail as "invalid credentials", not as a 400.
  @IsString()
  @MaxLength(128)
  password: string;
}

export class SignUpDto {
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Name is too short' })
  @MaxLength(100)
  name: string;

  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Enter a valid email' })
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(8, { message: 'Use at least 8 characters' })
  // Upper bound so nobody can make the server hash megabytes of input.
  @MaxLength(128)
  password: string;
}
