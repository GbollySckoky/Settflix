import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { AuthDto } from "../presentation/dto/auth.dto.js";
import { PrismaService } from "../../../infrastructure/database/prisma.service.js";
import { randomInt, createHmac, timingSafeEqual } from "crypto";
import { ConfigService } from '@nestjs/config';
import { MAX_VERIFICATION_ATTEMPTS, VERIFICATION_CODE_EXPIRATION_MINUTES } from "../presentation/constant/auth.constant.js";
import * as bcrypt from 'bcrypt';
import { Role } from "../../../common/presentation/enum/role.enum.js";
import { JwtService } from '@nestjs/jwt';


@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService, // here's your database tool A database tool (PrismaService) to save and fetch users
        private readonly config: ConfigService,
        private readonly jwtService: JwtService,
    ) {}
    async Signup (authDto: AuthDto) {
        const verificationCode = this.generateVerificationCode();
        const hashedVerificationCode = this.hashVerificationCode(authDto.email, verificationCode);

        const hashedPassword = await bcrypt.hashSync(authDto.passwordHash, 10); // Hash the password before saving
        const user = await this.prisma.db.orm.public.User.create({
            firstName: authDto.firstName,
            lastName: authDto.lastName,
            email: authDto.email,
            passwordHash: hashedPassword,     
            verificationCode: hashedVerificationCode,
            verificationCodeExpiresAt: new Date(
                Date.now() + VERIFICATION_CODE_EXPIRATION_MINUTES), // 10 minutes from now
            verificationAttempts: 0, // Initialize attempts to 0
        }).catch((error: unknown) => this.handleRegistrationError(error));;
        
        return {
            message: `${user.firstName} ${user.lastName} registered successfully. Please check your email for the verification code.`,
            verificationCode: verificationCode, // In a real application, you would send this via email instead of returning it
        };
    }

    private generateVerificationCode() {
        return randomInt(100000, 1000000).toString();
    }

    private handleRegistrationError(error: unknown): never {
        if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
        ) {
        throw new ConflictException('Email already in use');
        }
        throw error;
    }

    async verifyCode (email: string, code: string) {
        const user = await this.prisma.db.orm.public.User
        .whereUnique({ email })
        // Select only the fields we need to minimize data transfer and improve performance
            .select(
                'id',
                'email',
                'verificationCode',
                'verificationCodeExpiresAt',
                'verificationAttempts',
            )  /*
               * first() is used to get the first record that matches the query. 
               * Since email is unique, it should return at most one user.
               ***/ 
            .first();

        if (!user) {
            throw new ConflictException('User not found');
        }

        if (user.verificationAttempts >= MAX_VERIFICATION_ATTEMPTS) {
            throw new ConflictException('Maximum verification attempts exceeded');
        }

        if (
            !user.verificationCode ||
            !user.verificationCodeExpiresAt ||
            user.verificationCodeExpiresAt.getTime() <= Date.now()
        ) {
            throw new BadRequestException(
                'Verification code has expired. Please request a new code.',
            );
        }

        const codeMatches = await this.matchesVerificationCode(
            email,
            code,
            user.verificationCode
        );
        if (!codeMatches) {
            const verificationAttempts = user.verificationAttempts + 1;
            await this.prisma.db.orm.public.User
                .whereUnique({ email })
                .update({ verificationAttempts });
            throw new ConflictException('Invalid verification code');
        }

        return {
            message: 'Account verified successfully',
            // 4. Return a token immediately (user is logged in after registering). ? DOES IT SAVES THE ID AND MAIL IN THE TOKEN?
            ...this.signToken(user.id, user.email, Role.OWNER),
        };
    }

    private hashVerificationCode(email: string, verificationCode: string) {
        const key = this.config.getOrThrow('JWT_SECRET_KEY');
        const hashedVerificationCode = createHmac('sha256', key)
        .update(`${email}${verificationCode}`)
        .digest('hex');
        return `${hashedVerificationCode}`;
    }

    private async matchesVerificationCode(
        email: string,
        code: string,
        stored: string,
    ): Promise<boolean> {
        // Codes issued before deployment remain valid until their existing expiry.
        if (/^\$2[aby]\$/.test(stored)) return bcrypt.compare(code, stored);
        const digest = stored.replace(/^hmac-sha256:/, '');
        if (!/^[a-f0-9]{64}$/.test(digest)) return false;
        return timingSafeEqual(
            Buffer.from(this.hashVerificationCode(email, code), 'hex'),
            Buffer.from(digest, 'hex'),
        );
    }

    private signToken(id: string, email: string, role: Role): { access_token: string } {
        return {
            access_token: this.jwtService.sign({ sub: id, email, role }),
        };
    }
}
