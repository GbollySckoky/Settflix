export function isUniqueViolation(error: unknown) {
  return (
    error !== null &&
    typeof error === 'object' &&
    (('sqlState' in error && error.sqlState === '23505') ||
      ('code' in error && (error.code === '23505' || error.code === 'P2002')))
  );
}
