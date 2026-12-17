import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsString } from "class-validator";

export class CustomerDto {
    @IsString()
    @IsEmail()
    @ApiProperty({ format: 'email', example: 'sam@example.com' })
    email: string

    @IsString()
    @ApiProperty({ example: 'Sam', minLength: 1 })
    firstName: string

    @IsString()
    @ApiProperty({ example: 'Sam', minLength: 1 })
    lastName: string

    @IsString()
    @ApiProperty({ example: 'Sam', minLength: 1 })
    phone: string
}