# Response interceptor

The response interceptor gives successful JSON responses a consistent shape. It is registered globally in `src/main.ts`.

For example, `GET /` returns:

```json
{
  "success": true,
  "data": "Hello World!"
}
```

When Nest calls `intercept()`, `next.handle()` gives the interceptor an RxJS observable for the result of the request. The `map()` operator wraps the successful result before Nest sends it. An undefined result becomes `data: null` so the JSON body still has a `data` field.

The controller still controls the HTTP status code. If the request throws an `HttpException`, it propagates to the existing global exception filter, which produces the error response with `success: false`.
