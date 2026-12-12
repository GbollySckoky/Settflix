/**
 * Filter in nestjs that catches HTTP exceptions and formats the response.
 * Filters in NestJS are generally referred to as exception filters.
 * Their purpose is to catch exceptions and control how errors are returned to the client.
 * Imagine your payment use case throws an exception:
 * 
 */
/***
 * Purpose: Right now your errors return inconsistent shapes. For example a
 * 400 looks different from a 409 which looks different from a 500.
 * The filter makes every error response look the same
 *
 * Without it, NestJS returns its default error shape which you can't control. With it,
 * your frontend always knows exactly what to expect from every error — same structure every time regardless of what went wrong.
 */

import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
} from '@nestjs/common';

import { Request, Response } from 'express';
import { ExceptionResponse } from '../interface/http.interface.js';

@Catch(HttpException)
export class HttpExceptionFilter
  implements ExceptionFilter
{
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();

    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status = exception.getStatus();

    const exceptionResponse = exception.getResponse();


    const message =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : (exceptionResponse as ExceptionResponse).message;

    const error =
      typeof exceptionResponse === 'object'
        ? (exceptionResponse as ExceptionResponse).error
        : null;

    response.status(status).json({
      success: false,
      statusCode: status,
      message: exception.message,
      path: request.path,
      timestamp: new Date().toISOString(),
    });
  }
}