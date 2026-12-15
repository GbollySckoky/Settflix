import { IsNotEmpty, IsString } from "class-validator";

export class AuthUserLoginDto {
    @IsString()
    @IsNotEmpty()
    email: string;

    @IsString()
    @IsNotEmpty()
    passwordHash: string;
}