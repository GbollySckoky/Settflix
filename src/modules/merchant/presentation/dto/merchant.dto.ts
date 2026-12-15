import { IsString } from "class-validator";

export class MerchantDto {
    @IsString()
    businessName: string;

    @IsString()
    website: string;

    @IsString()
    country: string;
}