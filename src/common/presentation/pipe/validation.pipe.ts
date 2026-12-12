import { Injectable } from "@nestjs/common";
import { ValidationPipe } from '@nestjs/common';

/**
 * Validate and transform request data using the built-in ValidationPipe from NestJS.
 * This custom pipe extends the default ValidationPipe to provide additional configuration options.
 */

@Injectable()
export class CustomValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true, // Removes properties that aren't defined in your DTO. 
      forbidNonWhitelisted: true, // Throws an error if non-whitelisted properties are present in the request. 
      transform: true,// Automatically transforms payloads to be objects typed according to their DTO classes.
    });
  }
}